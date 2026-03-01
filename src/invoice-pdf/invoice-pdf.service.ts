import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import * as path from 'path';
import { BcAgentService } from '../bc-agent/bc-agent.service';
import { Browser } from 'puppeteer';
import { readFileSync } from 'fs';
import { TranslationService } from './translation.service';
import DOMPurify from 'dompurify';
import { JSDOM } from 'jsdom';
import { getDomainFromOrderNotes } from 'src/common/utils/send-email.helpers';

@Injectable()
export class InvoicePDFService {
  private readonly logger = new Logger(InvoicePDFService.name);

  constructor(
    private readonly bcAgent: BcAgentService,
    private readonly translationService: TranslationService,
  ) {}

  private detectLanguage(customerMessage: string): 'en' | 'ar' {
    try {
      const message = JSON.parse(customerMessage);
      return message.locale === 'ar' ? 'ar' : 'en';
    } catch (error) {
      return 'en';
    }
  }

  async generatePDF(bcCustomerId, orderId: number, req?:any) {
    try {
      const { window } = new JSDOM('');
      const purifier = DOMPurify(
        window as unknown as Window & typeof globalThis,
      );
      let htmlContent = readFileSync(
        path.resolve(__dirname, './template/htmlTemplate.html'),
        'utf-8',
      );
      const dukkanLogobase64 = readFileSync(
        path.resolve(__dirname, './template/logo-dukkan.svg'),
      ).toString('base64');

      const paxLogobase64 = readFileSync(
        path.resolve(__dirname, './template/logo-pax.svg'),
      ).toString('base64');
      
      const storeDetails = await this.bcAgent.getStoreDetails();
      const order = await this.bcAgent.getAnOrder(orderId, {
        include: 'consignments.line_items',
      });

      if (!order?.id) {
        return { statusCode: HttpStatus.NOT_FOUND, message: 'order_not_found' };
      }

    if (order?.customer_id !== bcCustomerId) {
        const metafields = await this.bcAgent.getAllCustomerMetafields({
            namespace: "peoplex",
            key: `peoplex_account_${req.user.qdfId}`,
            include_fields: "resource_id,resource_type",
        });

        const isCustomerLinked = metafields?.data?.some(
            item => item.resource_id === order?.customer_id
        );

        if (!isCustomerLinked) {
            return { isError: true, statusCode: HttpStatus.CONFLICT, message: "customer_id_mismatch" };
        }
    } 

    // if (order?.customer_id != req.user.bcCustomerId) {
    //   return { isError: true, statusCode: HttpStatus.CONFLICT, message: "customer_id_mismatch" };
    // }

      const orderProducts = await this.bcAgent.getListOrderProducts(orderId);
      const staffDetails = JSON.parse(order.customer_message);
      const language = this.detectLanguage(order.customer_message);
      const translations = this.translationService.getAllTranslations(language);
      const currencies = await this.bcAgent.getAllCurrencies();
      const domainName = getDomainFromOrderNotes(order?.customer_message);
      const formatedCurrencies = {};

      currencies.forEach((currencyObject) => {
        if (currencyObject.enabled === true) {
          formatedCurrencies[currencyObject.currency_code] = {
            id: currencyObject.id,
            exchangeRate: Number(currencyObject.currency_exchange_rate),
            token: currencyObject.token,
            code: currencyObject.currency_code,
          };
        }
      });

      const convertCurrency = order?.currency_code === 'QAR' ? 'USD' : 'QAR';
      const convertedGrandTotal = this.getCurrencyBasedPrice(
        order.total_inc_tax,
        formatedCurrencies['USD'].exchangeRate,
        order?.currency_code !== 'QAR',
      );
      const convertedCurrencyInfo = {
        convertedGrandTotal,
        convertCurrencyCode: formatedCurrencies[convertCurrency].code,
      };

      // Replace placeholders with translations
      htmlContent = htmlContent
        .replaceAll('{{BASE64_LOGO}}', staffDetails.customerType === 'pax' ? paxLogobase64 : dukkanLogobase64)
        .replace('{{LANG}}', language)
        .replace('{{DIR}}', language === 'ar' ? 'rtl' : 'ltr')
        .replace(
          '{{TITLE}}',
          translations.title.replace('{orderId}', orderId.toString()),
        )
        .replace('{{ORDER_ITEMS}}', translations.orderItems)
        .replace('{{SHIPPING_ADDRESS}}', translations.shippingAddress)
        .replace('{{QTY}}', translations.qty)
        .replace('{{CODE_SKU}}', translations.codeSku)
        .replace('{{PRODUCT_NAME}}', translations.productName)
        .replace('{{PRICE}}', translations.price)
        .replace('{{TOTAL}}', translations.total)
        .replace('{{COMMENTS}}', translations.comments);

      const channelDetails = await this.bcAgent.getChannelSiteDetails(
        order.channel_id,
      );

      const channelUrl = channelDetails.data.url ?? '';
      let browser: Browser | undefined | null;
      if (process.env.NODE_ENV !== 'local-development') {
        const chromium = require('@sparticuz/chromium');
        // Optional: If you'd like to disable webgl, true is the default.
        chromium.setGraphicsMode = false;
        const puppeteer = require('puppeteer');
        browser = await puppeteer.launch({
          args: [
            '--no-sandbox',
            '--disable-dev-shm-usage', // Important for shared memory issues
            '--disable-gpu',
          ],
          timeout: 0,
          defaultViewport: chromium.defaultViewport,
          headless: true,
        });
      } else {
        const puppeteer = require('puppeteer');
        browser = await puppeteer.launch({
          headless: true,
          args: ['--no-sandbox'],
        });
      }
      
      // CYBER SEC FIX: Bug 8398 //
      const safeOrder = JSON.parse(purifier.sanitize(JSON.stringify(order)));
      const safeOrderProducts = JSON.parse(
        purifier.sanitize(JSON.stringify(orderProducts)),
      );
      const safeStaffDetails = JSON.parse(
        purifier.sanitize(JSON.stringify(staffDetails)),
      );
      const safeStoreDetails = JSON.parse(
        purifier.sanitize(JSON.stringify(storeDetails)),
      );
      const safeChannelUrl = purifier.sanitize(channelUrl);

      try {
        const page = await browser.newPage();

        // Set document direction based on detected language
        if (language === 'ar') {
          await page.evaluate(() => {
            document.documentElement.dir = 'rtl';
          });
        }

        await page.setContent(htmlContent);
        await Promise.all([
          page.evaluate(
            ([
              order,
              orderProducts,
              staffDetails,
              storeDetails,
              channelUrl,
              language,
              convertedCurrencyInfo,
              domainName
            ]) => {
              document.title =
                language === 'ar'
                  ? `${storeDetails.name} إيصال للطلب #${order.id}`
                  : `${storeDetails.name} receipt for order #${order.id}`;

              const logoImageBody = document.querySelector(
                '#logoImage',
              ) as HTMLImageElement;
              logoImageBody.alt = storeDetails.name;

              const storeUrl = document.querySelector('#storeUrl');
              storeUrl.setAttribute('href', channelUrl);

              const invoiceTitleBody =
                document.querySelector('#invoiceTitleBody');
              invoiceTitleBody.innerHTML =
                language === 'ar'
                  ? `${storeDetails.name} إيصال للطلب #${order.id}`
                  : `${storeDetails.name} receipt for order #${order.id}`;

              const storeAddressBody =
                document.querySelector('#storeAddressBody');
              storeAddressBody.innerHTML = `${storeDetails.address}`;

              const formatPrice = (price) => {
                // Parse the price and convert it to a fixed decimal format
                const parsedPrice = parseFloat(price).toFixed(2);

                // Split the integer and decimal parts
                // eslint-disable-next-line prefer-const
                let [integerPart, decimalPart] = parsedPrice.split('.');

                const regex = /(\d)(?=(\d{3})+(?!\d))/g;

                const formattedInteger = integerPart.replace(regex, '$1,');

                return decimalPart
                  ? `${formattedInteger}.${decimalPart}`
                  : formattedInteger;
              };

              function extractDate(datetimeStr: string) {
                const date = datetimeStr.split(' ')[0]
                return date ? formatDate(date) : 'N/A';
              }

              function formatDate(dateStr: string): string {
                // Input: "24/09/2025"
                const [day, month, year] = dateStr.split("/");
              
                const months = [
                  "January", "February", "March", "April", "May", "June",
                  "July", "August", "September", "October", "November", "December"
                ];
              
                // Add suffix to day
                const dayNum = parseInt(day, 10);
                const suffix =
                  dayNum % 10 === 1 && dayNum !== 11 ? "st" :
                  dayNum % 10 === 2 && dayNum !== 12 ? "nd" :
                  dayNum % 10 === 3 && dayNum !== 13 ? "rd" : "th";
              
                return `${dayNum}${suffix} ${months[parseInt(month, 10) - 1]} ${year}`;
              }
              
              function getTimeFromDateTime(dateTimeStr: string) {
                const parts = dateTimeStr.split(' ');
                return parts.length === 2 ? parts[1] : null;
              }

              function formatLocation(location: string): string {
                if (!location) return '';

                const lowerCaseLoc = location.toLowerCase();

                if (lowerCaseLoc.includes('arrival')) {
                  return 'Arrivals';
                } else if (lowerCaseLoc.includes('departure')) {
                  return 'Departures / Transit';
                } else {
                  return location; // Keep office locations as is
                }
              }

              const customerAddress = (invoiceHeading: any, data: any) => `
                <div class="InvoiceHeading">${
                  language === 'ar'
                    ? invoiceHeading === 'Billing Details'
                      ? 'تفاصيل الفواتير'
                      : 'تفاصيل الشحن'
                    : invoiceHeading
                }</div>
                  <strong>${data.billing_address.first_name + ' ' + data.billing_address.last_name}</strong><br>
                  ${data.billing_address.street_1}<br/>
                  ${data.billing_address.city}<br />
                  ${data.billing_address.state}<br />
                  <dl></dl>
                  ${
                    data.billing_address.phone
                      ? `<div>${language === 'ar' ? 'الهاتف' : 'Phone'}: ${data.billing_address.phone}</div>`
                      : ''
                  }
                <div style="">
                  ${language === 'ar' ? 'البريد الإلكتروني' : 'Email'}: ${data.billing_address.email}
                </div>`;

              function escapeHtml(str: string) {
                return String(str)
                  .replace(/&/g, '&amp;')
                  .replace(/</g, '&lt;')
                  .replace(/>/g, '&gt;')
                  .replace(/"/g, '&quot;')
                  .replace(/'/g, '&#039;');
              }
              const billingAddressBody = document.querySelector(
                '#billingAddressBody',
              );
              billingAddressBody.innerHTML = customerAddress('Billing Details', order);

              const shippingAddressBody = document.querySelector(
                '#shippingAddressBody',
              );
              shippingAddressBody.innerHTML = customerAddress('Shipping Details', order);

              const invoiceDetails = (order: any, data: any) => `
                  <div class="InvoiceDetailsLeft">
                    <div class="DetailRow">
                      <div class="Label">${language === 'ar' ? 'الطلب' : 'Order'}:</div>
                      <div class="Value">#${order.id}</div>
                    </div>
                    <div class="DetailRow">
                      <div class="Label">${language === 'ar' ? 'طريقة الدفع' : 'Payment Method'}:</div>
                      <div class="Value">${
                        order.payment_method.toLowerCase() == 'dsd'
                          ? language === 'ar'
                            ? 'خصم من الراتب'
                            : 'Salary Deduction'
                          : order.payment_method
                      } (${
                        order.payment_method.toLowerCase() == 'dsd'
                          ? formatPrice(Math.round(order.total_inc_tax))
                          : formatPrice(order.total_inc_tax)
                      })</div>
                    </div>
                  </div>
                  <div class="InvoiceDetailsRight">
                    <div class="DetailRow">
                      <div class="Label">${language === 'ar' ? 'تاريخ الطلب' : 'Order Date'}:</div>
                      <div class="Value">${order.formatedCreatedDate} </div>
                    </div>
                    <div class="DetailRow">
                      <div class="Label">${language === 'ar' ? 'طريقة الشحن' : 'Shipping Method'}:</div>
                      <div class="Value" style="text-transform: Capitalized">${
                        formatLocation(data.deliveryDetails.pickupType) ?? 'N/A'
                      }</div>
                    </div>
                  </div>`;

              const originalDate = order.date_created;
              const dateObj = new Date(originalDate);
              const month = dateObj.getMonth() + 1;
              const formattedMonth = (month < 10 ? '0' : '') + month;
              const formattedDay = ('0' + dateObj.getDate()).slice(-2);
              const formatedCreatedDate = `${formattedDay}/${formattedMonth}/${dateObj.getFullYear()}`;

              const invoiceDetailsBody = document.querySelector(
                '#invoiceDetailsBody',
              );
              invoiceDetailsBody.innerHTML = invoiceDetails(
                { formatedCreatedDate, ...order },
                staffDetails,
              );

              const invoiceItemList = (data: any, orderProducts: any) => `
                ${orderProducts
                  .map((product: any) => {
                    return `
                    <tr class="">
                          <td class="ProductQuantity">${product.quantity}</td>
                          <td class="ProductSku">${product.sku}</td>
                          <td class="ProductDetails">${product.name}</td>
                          <td class="ProductCost">${data.currency_code} ${formatPrice(product.price_ex_tax)}</td>
                          <td class="ProductTotal">${data.currency_code} ${formatPrice(product.total_ex_tax)}</td> 
                  </tr>`;
                  })
                  .join('')}`;

              const invoiceItemListBody = document.querySelector(
                '#invoiceItemListBody',
              );
              invoiceItemListBody.innerHTML = invoiceItemList(order, orderProducts);

              const invoiceTotals = (data: any) => `
                <tr class="InvoiceSubtotal InvoiceTotalRow">
                  <td class="Title" colspan="4">${language === 'ar' ? 'المجموع الفرعي' : 'Subtotal'}:</td>
                  <td class="Total">${data.currency_code} ${formatPrice(data.subtotal_inc_tax)}</td>
                </tr>    

                ${
                  parseFloat(Number(data.discount_amount).toFixed(2)) != 0.0
                    ? `
                <tr class="InvoiceSubtotal InvoiceTotalRow">
                  <td class="Title" colspan="4">${language === 'ar' ? 'تم التوفير بفضل العروض' : 'Saved thanks to offers'}:</td>
                  <td class="Total">- ${data.currency_code} ${formatPrice(data.discount_amount)}</td>
                </tr>`
                    : ''
                }

                <tr class="InvoiceTax-VAT InvoiceTotalRow">
                  <td class="Title" colspan="4">${language === 'ar' ? 'ضريبة القيمة المضافة' : 'VAT'}:</td>
                  <td class="Total">${data.currency_code} ${formatPrice(data.total_tax)}</td>
                </tr>

                <tr class="InvoiceTotal InvoiceTotalRow">
                  <td class="Title" colspan="4">${language === 'ar' ? 'المجموع الكلي' : 'Grand total'}:</td>                
                  <td class="Total"> ${data.currency_code} ${formatPrice(data.total_inc_tax)}</td>
                </tr>

                <tr class="InvoiceSubtotal InvoiceTotalRow multiCurrency">
                  <td class="Title" colspan="4"></td>                
                  <td class="Total">${convertedCurrencyInfo.convertCurrencyCode} ${convertedCurrencyInfo.convertedGrandTotal}</td>
                </tr>                
              `;

              const invoiceTotalsBody =
                document.querySelector('#invoiceTotalsBody');
              invoiceTotalsBody.innerHTML = invoiceTotals(order);

              const invoiceComments = (
                staffDetails: any,
                customerName: any,
              ) => {
                let message = '';
                if (staffDetails.customerType === 'staff') {
                  if (staffDetails.aviosEarned) {
                    message = `${
                      customerName.length > 0 &&
                      (language === 'ar'
                        ? `مرحباً ${customerName},`
                        : `Hi ${customerName},`)
                    } ${language === 'ar' ? 'شكراً لتسوقك معنا.' : 'Thanks for shopping with us.'}`;
                  } else {
                    message = `${
                      customerName.length > 0 &&
                      (language === 'ar'
                        ? `مرحباً ${customerName},`
                        : `Hi ${customerName},`)
                    } ${language === 'ar' ? 'شكراً لتسوقك معنا.' : 'Thanks for shopping with us.'}`;
                  }
                } else if (staffDetails.customerType === 'pax') {
                  if (staffDetails.privilegeClubNumber) {
                    if (staffDetails.aviosEarned) {
                      message = `${
                        customerName.length > 0 &&
                        (language === 'ar'
                          ? `مرحباً ${customerName},`
                          : `Hi ${customerName},`)
                      } ${language === 'ar' ? 'شكراً لتسوقك معنا.' : 'Thanks for shopping with us.'}`;
                    } else {
                      message = `${
                        customerName.length > 0 &&
                        (language === 'ar'
                          ? `مرحباً ${customerName},`
                          : `Hi ${customerName},`)
                      } ${language === 'ar' ? 'شكراً لتسوقك معنا.' : 'Thanks for shopping with us.'}`;
                    }
                  } else {
                    if (staffDetails.aviosEarned) {
                      message = `${
                        customerName.length > 0 &&
                        (language === 'ar'
                          ? `مرحباً ${customerName},`
                          : `Hi ${customerName},`)
                      } ${language === 'ar' ? 'شكراً لتسوقك معنا.' : 'Thanks for shopping with us.'}`;
                    } else {
                      message = `${
                        customerName.length > 0 &&
                        (language === 'ar'
                          ? `مرحباً ${customerName},`
                          : `Hi ${customerName},`)
                      } ${language === 'ar' ? 'شكراً لتسوقك معنا.' : 'Thanks for shopping with us.'}`;
                    }
                  }
                }
                return message;
              };

              const commentBody = document.querySelector('#commentBody');
              commentBody.innerHTML = invoiceComments(
                  staffDetails,
                  order.billing_address.first_name +
                    ' ' +
                    order.billing_address.last_name,
                );

              const collectionDetails = (data: any, channelUrl: any) => `
                <div class="InvoiceHeading">${language === 'ar' ? 'تفاصيل الاستلام' : 'Collection Details'}</div>
                <div class="DetailRow">
                  <div class="Label">${language === 'ar' ? 'موقع الاستلام' : 'Collection Location'}</div>
                  <div class="Value">${formatLocation(data?.deliveryDetails?.deliveryLocation) ?? 'N/A'}</div>
                </div>
                <div class="DetailRow">
                  <div class="Label">${language === 'ar' ? 'طريقة التسليم' : 'Delivery Method'}</div>
                  <div class="Value">${data?.deliveryDetails?.deliveryMethod === 'gateDelivery' ? 'Gate Delivery' : 'Pick-up Point'}</div>
                </div>
                <div class="DetailRow">
                  <div class="Label">${language === 'ar' ? 'التسليم السريع' : 'Express Delivery'}</div>
                  <div class="Value">${data?.deliveryDetails?.isExpressDelivery === true ? 'Yes' : 'No'}</div>
                </div>
                <div class="DetailRow">
                  <div class="Label">${language === 'ar' ? 'رقم الرحل' : 'Flight Number'}</div>
                  <div class="Value">
                    <div class="Value">${data?.deliveryDetails?.flightDetails?.carrierCode ?? ""} ${data?.deliveryDetails?.flightDetails?.flightNumber ?? 'N/A'}</div>
                  </div>
                </div>
                <div class="DetailRow">
                  <div class="Label">${language === 'ar' ? 'تاريخ الاستلام' : 'Collection Date'}</div>
                  <div class="Value">${extractDate(data?.deliveryDetails?.pickupDate) ?? 'N/A'}</div>
                </div>
                <div class="DetailRow">
                  <div class="Label">${language === 'ar' ? 'وقت الاستلام' : 'Collection Time'}</div>
                  <div class="Value">${data?.deliveryDetails?.pickUpSlot || '-'}</div>
                </div>`;

              const collectionDetailsBody = document.querySelector(
                '#collectionDetailsBody',
              );
              collectionDetailsBody.innerHTML = collectionDetails(
                staffDetails,
                channelUrl,
              );

              const invoiceStoreDetails = (data: any, channelUrl: any) => `
                <div class="InvoiceHeading">${language === 'ar' ? 'المتجر' : 'Store'}</div>
                <div class="DetailRow">
                  <div class="Label">${language === 'ar' ? 'اسم المتجر' : 'Store Name'}</div>
                  <div class="Value">${data.name}</div>
                </div>
                <div class="DetailRow">
                  <div class="Label">${language === 'ar' ? 'المتجر الإلكتروني' : 'Online Store'}</div>
                  <div class="Value">
                    <a href="${domainName}" target="_blank" rel="noopener noreferrer">
                      ${domainName}</a>
                  </div>
                </div>
                <div class="DetailRow">
                  <div class="Label">${language === 'ar' ? 'المتجر الفعلي' : 'Offline Store'}</div>
                  <div class="Value">${data.address}</div>
                </div>`;

              // Update table headers with translations
              const tableHeaders =
                document.querySelectorAll('.InvoiceTable th');
              tableHeaders[1].textContent =
                language === 'ar' ? 'الكمية' : 'Qty';
              tableHeaders[2].textContent =
                language === 'ar' ? 'الرمز/الرمز التعريفي' : 'Code/SKU';
              tableHeaders[3].textContent =
                language === 'ar' ? 'اسم المنتج' : 'Product Name';
              tableHeaders[4].textContent =
                language === 'ar' ? 'السعر' : 'Price';
              tableHeaders[5].textContent =
                language === 'ar' ? 'المجموع' : 'Total';

              const commentHeading = document.querySelector(
                '.InvoiceComments .InvoiceHeading',
              );
              commentHeading.textContent =
                language === 'ar' ? 'تعليقات' : 'Comments';

              const invoiceStoreDetailsBody = document.querySelector(
                '#invoiceStoreDetailsBody',
              );
              invoiceStoreDetailsBody.innerHTML = invoiceStoreDetails(storeDetails, channelUrl);
            },
            [
              safeOrder,
              safeOrderProducts,
              safeStaffDetails,
              safeStoreDetails,
              safeChannelUrl,
              language,
              convertedCurrencyInfo,     
              domainName         
            ],
          ),
        ]);

        //To reflect CSS used for screens instead of print
        await page.emulateMediaType('screen');

        // Download the PDF
        const pdf = await page.pdf({
          margin: { top: '50px', right: '50px', bottom: '50px', left: '50px' },
          printBackground: true,
          format: 'A4',
        });

        await browser.close();

        return pdf;
      } catch (error) {
        await browser.close();
        this.logger.error(`Invoice Error - ${error}`);
        throw new HttpException(error, 422, { cause: new Error(error.data) });
      }
    } catch (error) {
      this.logger.error(`Error generating PDF: ${error.message}`, error.stack);
      throw error;
    }
  }

  getCurrencyBasedPrice = (
    price: number,
    exchangeRate: number,
    toBasePrice = false,
  ) => {
    const roundToTwoDecimals = (value: number): number => {
      const factor = 100;
      const temp = value * factor;
      const thirdDigit = Math.floor((temp * 10) % 10);

      return thirdDigit >= 5
        ? Math.ceil(temp) / factor
        : Math.floor(temp) / factor;
    };

    const converted = toBasePrice ? price / exchangeRate : price * exchangeRate;

    return this.priceFormatter(roundToTwoDecimals(converted));
  };

  priceFormatter = (price) => {
    // Parse the price and convert it to a fixed decimal format
    const parsedPrice = parseFloat(price).toFixed(2);

    // Split the integer and decimal parts
    // eslint-disable-next-line prefer-const
    let [integerPart, decimalPart] = parsedPrice.split('.');

    const regex = /(\d)(?=(\d{3})+(?!\d))/g;

    const formattedInteger = integerPart.replace(regex, '$1,');

    return decimalPart
      ? `${formattedInteger}.${decimalPart}`
      : formattedInteger;
  };
}
