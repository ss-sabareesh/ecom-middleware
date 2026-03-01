import { Injectable } from '@nestjs/common';
import { BcAgentService } from 'src/bc-agent/bc-agent.service';
import { MailerService } from 'src/mailer/mailer.service';
import {
  getDomainFromOrderNotes,
  getLocaleFromOrderNotes,
  loadTemplateHtml,
} from 'src/common/utils/send-email.helpers';
import { InvoicePDFService } from 'src/invoice-pdf/invoice-pdf.service';
import { PrismaService } from 'src/prisma/prisma.service';
import { DsdService } from 'src/dsd/dsd.service';

@Injectable()
export class WebhooksService {
  constructor(
    private readonly mailerService: MailerService,
    private readonly bcAgent: BcAgentService,
    private readonly invoicePDFService: InvoicePDFService,
    private readonly prisma: PrismaService,
    private readonly dsd:DsdService,
  ) {}

  private getCustomerType(customerMessage: string): string {
    try {
      const parsed = JSON.parse(customerMessage);
      return parsed?.customerType || 'pax';
    } catch {
      return 'pax';
    }
  }

  private getSubject(
    template: string,
    locale: string,
    status?: string,
    orderId?: string,
  ): string {
    const isAr = locale === 'ar';

    // Map DB/API statuses to localized Arabic strings
    const statusMap: Record<string, string> = {
      COMPLETED: 'مكتمل',
      Completed: 'مكتمل',
      AWAITING_PICKUP: 'في انتظار الاستلام',
      'Awaiting Pickup': 'في انتظار الاستلام',
      HAVING_AN_ISSUE: 'يواجه مشكلة',
      'Having an Issue': 'يواجه مشكلة',
      CANCELLED: 'ملغي',
      Cancelled: 'ملغي',
      REFUNDED: 'تم استرداد المبلغ',
      Refunded: 'تم استرداد المبلغ',
      PARTIALLY_REFUNDED: 'تم استرداد جزء من المبلغ',
      'Partially Refunded': 'تم استرداد جزء من المبلغ',
      AWAITING_FULFILLMENT: 'طلب جديد', 
      'New Order': 'طلب جديد',
    };

    const localizedStatus = isAr ? statusMap[status] || status : status;

    const subjectMap = {
      'new-order': isAr
        ? `تأكيد طلبك (#${orderId})`
        : `Your Order Confirmation (#${orderId})`,
      'order-updated': isAr
        ? `تم تحديث طلبك ${orderId} إلى ${localizedStatus}`
        : `Your Order ${orderId} is ${localizedStatus}`,
      'abandoned-cart': isAr
        ? 'سلة التسوق الخاصة بك في انتظارك'
        : 'Your Shopping Bag is Waiting',
      'order-pickup-updated': isAr
        ? `تم تحديث معلومات الاستلام لطلبك (#${orderId})`
        : `Your Pickup Information Updated for Order (#${orderId})`,
    };

    return (
      subjectMap[template] ||
      (isAr ? '📧 إشعار من QDF' : '📧 Notification from QDF')
    );
  }

  private priceFormatter = (value: any) => {
    const numericValue = isNaN(parseFloat(value))
      ? 0
      : parseFloat(value).toFixed(2);
    let formattedValue = numericValue
      .toString()
      .replace(/\B(?=(\d{3})+(?!\d))/g, ',');

    return formattedValue;
  };

  private getCurrencyBasedPrice = (
    price: number,
    exchangeRate: number,
    toBasePrice = false,
  ) => {
    const converted = toBasePrice ? price / exchangeRate : price * exchangeRate;

    return this.priceFormatter(converted);
  };

  async processOrderWebhook(payload: any) {
    try {
      let orderProducts;
      const scope = payload?.scope;
      const orderId = payload?.dataId;
      let ccEmail: string | undefined;

      const orderData = await this.bcAgent.getAnOrder(orderId);

      orderProducts = await this.bcAgent.getListOrderProducts(orderId);
      orderProducts = await Promise.all(
        orderProducts.map(async (item: any) => {
          const productId = item.product_id;
          const images = await this.bcAgent.getProductImages(productId);
          return {
            ...item,
            thumbnail: images?.data?.[0]?.url_standard || null,
            currency_code: orderData.currency_code ?? 'QAR',
          };
        }),
      );

      const locale = getLocaleFromOrderNotes(orderData?.customer_message);
      const domainName = getDomainFromOrderNotes(orderData?.customer_message);
      const customerType = this.getCustomerType(orderData?.customer_message);
      const recipient = orderData?.billing_address?.email;

      const notificationLog = await this.prisma.notificationLogs.findUnique({
        where: { hashId: payload.hashId },
        select: { currentStatus: true },
      });

      if (customerType === 'friends_family') {
        ccEmail = await this.getStaffEmail(orderData?.customer_message);
      }

      const currencies = await this.bcAgent.getAllCurrencies();

      const filteredCurrencies = currencies
        .filter((c) => c.currency_code === 'USD' || c.currency_code === 'QAR')
        .reduce((acc, curr) => {
          acc[curr.currency_code] = curr;
          return acc;
        }, {});

      const currencyConversion = this.getCurrencyBasedPrice(
        Number(orderData.total_inc_tax),
        filteredCurrencies[
          orderData.default_currency_code == 'QAR' ? 'USD' : 'USD'
        ].currency_exchange_rate,
        orderData.default_currency_code === 'USD',
      ).replace(/[^\d.-]/g, '');

      const currencyObj = {
        primary_total_price: Number(orderData.total_inc_tax),
        primary_total_currency: orderData.default_currency_code,
        secondary_total_price: Number(currencyConversion),
        secondary_total_currency:
          orderData.default_currency_code === 'QAR' ? 'USD' : 'QAR',
      };

      const commonData = {
        order: {
          ...orderData,
          ...currencyObj,
          products: orderProducts,
          custom_status: notificationLog?.currentStatus,
        },
        currency_code: orderData?.currency_code || 'QAR',
        scope,
        locale,
        store: { domain_name: domainName },
        customerType,
        currentStatus: notificationLog?.currentStatus,
      };

      const send = async (templateKey: string) => {
        const templateHtml = loadTemplateHtml(templateKey);
        const subject = this.getSubject(
          templateKey,
          locale,
          notificationLog.currentStatus || '',
          orderData?.id,
        );
        const attachments: any = [];

        if (templateKey === 'new-order') {
          const invoicePdf = await this.invoicePDFService.generatePDF(
            Number(orderData?.customer_id),
            orderData?.id,
          );
          attachments.push({
            filename: `invoice-${orderData?.id}.pdf`,
            contentType: 'application/pdf',
            content: invoicePdf,
          });
        }

        await this.mailerService.sendMail(
          recipient,
          subject,
          templateHtml,
          commonData,
          templateKey,
          payload.hashId,
          templateKey === 'new-order' ? attachments : undefined,
          ccEmail ? ccEmail : undefined,
        );
      };

      switch (scope) {
        case 'store/order/statusUpdated':
          if (notificationLog.currentStatus === 'New Order') {
            await send('new-order');
          } else if (
            [
              'Completed',
              'Awaiting Pickup',
              'Having an Issue',
              'Cancelled',
              'Refunded',
              'Partially Refunded',
            ].includes(notificationLog.currentStatus)
          ) {
            await send('order-updated');
          }
          break;
        case 'store/order/pickupinfo/updated':
          await send('order-pickup-updated');
          break;
        default:
          console.warn(`❌ Unhandled webhook scope: ${scope}`);
      }
    } catch (error) {
      console.error(`❌ Error in processOrderWebhook:`, error);
      await this.prisma.notificationLogs.update({
        where: { hashId: payload.hashId },
        data: {
          attemptedCount: { increment: 1 },
        },
      });
      await this.prisma.emailLogs.create({
        data: {
          notificationLogId: (
            await this.prisma.notificationLogs.findUnique({
              where: { hashId: payload.hashId },
              select: { id: true },
            })
          )?.id,
          toEmail: null,
          subject: 'Cart Webhook Processing Failed',
          template: 'abandoned-cart',
          status: 'FAILED',
          errorMessage: error.message,
        },
      });
    }
  }

  async processCartWebhook(payload: any) {

    console.log("Processing cart webhook:", payload);
    const scope = payload.scope;

    try {
      let cartProducts;
      const webhookData = payload.data;
      const cartDataResponse = await this.bcAgent.getCart(payload?.dataId);
      const cartData = cartDataResponse.data;

      if (!cartData?.customer_id) {
        console.log(`🛑 No customer associated with cart: ${payload?.dataId}`);
        return;
      }

      const cartMetafields = await this.bcAgent.getCartMetafield(
        webhookData?.id,
      );
      const locale = cartMetafields?.data?.find(
        (meta) => meta.key === 'locale' && meta.namespace === 'customer cart',
      )?.value;

      const customerDetails = await this.bcAgent.getCustomer({
        'id:in': cartData.customer_id,
      });

      const domain =
        String(cartData.channel_id) === process.env.PAX_BC_CHANNEL_ID
          ? process.env.PAX_HOME_PAGE_URL
          : process.env.DUKKAN_HOME_PAGE_URL;

      cartProducts = cartData?.line_items?.physical_items.map((item: any) => ({
        ...item,
        currency_code: cartData.currency.code ?? 'QAR',
        locale,
      }));

      const recipient = cartData?.email;

      const commonData = {
        order: { ...cartData, products: cartProducts },
        customerDetails: customerDetails.data[0],
        currency_code: cartData.currency.code ?? 'QAR',
        scope,
        locale,
        store: { domain_name: domain },
      };

      const send = async (templateKey: string) => {
        const templateHtml = loadTemplateHtml(templateKey);
        const subject = this.getSubject(templateKey, locale);

        await this.mailerService.sendMail(
          recipient,
          subject,
          templateHtml,
          commonData,
          templateKey,
          payload.hashId,
        );
      };

      switch (scope) {
        case 'store/cart/abandoned':
          await send('abandoned-cart');
          break;
        default:
          console.warn(`❌ Unhandled webhook scope: ${scope}`);
      }
    } catch (err) {
      console.error(`❌ Error in processCartWebhook:`, err);
      await this.prisma.notificationLogs.update({
        where: { hashId: payload.hashId },
        data: {
          attemptedCount: { increment: 1 },
        },
      });
      await this.prisma.emailLogs.create({
        data: {
          notificationLogId: (
            await this.prisma.notificationLogs.findUnique({
              where: { hashId: payload.hashId },
              select: { id: true },
            })
          )?.id,
          toEmail: null,
          subject: 'Cart Webhook Processing Failed',
          template: 'abandoned-cart',
          status: 'FAILED',
          errorMessage: err.message,
        },
      });
    }
  }

  async processReviewRatingWebhook(payload: any) {
    try {
      console.log("Review Rating Webhook Payload:", payload);
      let ccEmail: string | undefined;
      const templateHtml = loadTemplateHtml('review-ratings');
      const order = await this.bcAgent.getAnOrder(payload.data.id);
      const locale = getLocaleFromOrderNotes(order.customer_message);
      const domainName = getDomainFromOrderNotes(order.customer_message);
      const customerType = this.getCustomerType(order?.customer_message);

      if (customerType === 'friends_family') {
        ccEmail = await this.getStaffEmail(order?.customer_message);
      }

      let orderProducts = await this.bcAgent.getListOrderProducts(order.id);
      orderProducts = await Promise.all(
        orderProducts.map(async (item: any) => {
          const productId = item.product_id;
          const images = await this.bcAgent.getProductImages(productId);
          return {
            ...item,
            thumbnail: images?.data?.[0]?.url_standard || null,
            store: { domain_name: domainName },
            locale,
          };
        }),
      );
      await this.mailerService.sendMail(
        order.billing_address.email,
        "Invitation to Review Products You've Recently Purchased",
        templateHtml,
        {
          order: { ...order, products: orderProducts },
          locale,
          store: { domain_name: domainName },
          scope: 'store/order/reviewRatings',
        },
        'review-ratings',
        payload.hash,
        [],
        ccEmail ? ccEmail : undefined,
      );
    } catch (error) {
      console.error(`❌ Error in processReviewRatingWebhook:`, error);
      await this.prisma.notificationLogs.update({
        where: { hashId: payload.hashId },
        data: {
          attemptedCount: { increment: 1 },
        },
      });
      await this.prisma.emailLogs.create({
        data: {
          notificationLogId: (
            await this.prisma.notificationLogs.findUnique({
              where: { hashId: payload.hashId },
              select: { id: true },
            })
          )?.id,
          toEmail: null,
          subject: 'Cart Webhook Processing Failed',
          template: 'abandoned-cart',
          status: 'FAILED',
          errorMessage: error.message,
        },
      });
    }
  }

  private async getStaffEmail(
    customerMessage: string,
  ): Promise<string | undefined> {
    try {
      const parsedData = JSON.parse(customerMessage);
      const staffId = parsedData?.staffId;

      if (!staffId) return undefined;

      const staffCustomer = await this.prisma.customer.findFirst({
        where: { staff_id: staffId },
      });

      if (!staffCustomer?.bc_customer_id) return undefined;

      const customerData = await this.bcAgent.getCustomer({
        'id:in': staffCustomer.bc_customer_id,
      });

      return customerData?.data?.[0]?.email;
    } catch (err) {
      console.error('Error fetching staff email:', err);
      return undefined;
    }
  }

  async triggerQdfWebhook(payload: any){
    const webhookResult = await this.dsd.dispatchWebhookNotification(payload);
    console.debug("Webhook dispatched for order status update", webhookResult);
    return webhookResult;
  }
}
