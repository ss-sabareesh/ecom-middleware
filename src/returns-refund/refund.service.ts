import {
  HttpException,
  HttpStatus,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { BcAgentService } from 'src/bc-agent/bc-agent.service';
import { PrismaService } from 'src/prisma/prisma.service';
import { ReturnStatus } from './enum/return-status.enum';
import {
  CreateRefundDto,
  ProductRefundDto,
  RefundSummaryDto,
} from './dto/returns.dto';
import { Prisma } from '@prisma/client';
import { RefundInterface } from './interfaces/return-refund.interface';
import { AttributeHelpers } from 'src/common/utils/attribute.helpers';
import { DsdRefundService } from './refund-methods/dsd.service';
import { CpgRefundService } from './refund-methods/cpg.service';
import { PaylaterRefundService } from './refund-methods/paylater.service';
import { BcOrderStatus } from '../bc-agent/enum/bc-order-status.enum';
import { DsdService } from 'src/dsd/dsd.service';
import { CryptoHelpers } from 'src/common/utils/crypto.helpers';

@Injectable()
export class RefundService {

  constructor(
    private readonly bcAgent: BcAgentService,
    private readonly prisma: PrismaService,
    private readonly attributeHelper: AttributeHelpers,
    private readonly dsdRefundService: DsdRefundService,
    private readonly cpfRefundService: CpgRefundService,
    private readonly paylaterRefundService: PaylaterRefundService,
    private readonly dsd:DsdService,
    private readonly cryptoHelper:CryptoHelpers,
  ) {}

  async refund(data: CreateRefundDto) {
    const { returnId, qcBy, orderId, notes} = data;

    try{
      const returnWithDetails = await this.prisma.returns.findFirst({
        where: {
          id: returnId,
        },
        include: {
          return_status: true,
          return_items: true
        },
      });

      console.log(JSON.stringify(returnWithDetails))
      
      if (!returnWithDetails) {
        throw new NotFoundException({
          shortCode: 'record_not_found',
          message: 'Data not found',
        });
      }
      
      if(returnWithDetails.return_status_id == ReturnStatus.REFUNDED){
        return {
          isError: true,
          statusCode: HttpStatus.OK,
          shortCode: "refund_already_issued",
          message: "Refund has been issues already",
          error:{}
        }
      }

      const bcOrderId = returnWithDetails?.order_id;
      const refundItems = await this.transformReturnItems(returnWithDetails)

      console.log("refundItems", refundItems)
      // const refundQuoteResponse = await this.bcAgent.refundQuota(bcOrderId, refundItems);
      // console.debug("refundQuoteResponse", refundQuoteResponse)
      //const bcOrderId = returnWithDetails?.order_id;
      let returnReason = [];
      let response = null;
      let returnRefundAmount = returnWithDetails?.refund_amount;
      let totalRefundedInformation = await this.getRefundSummary(bcOrderId);
      const refundedAmountSum: number = totalRefundedInformation?.totalReturnRefund ? totalRefundedInformation?.totalReturnRefund: 0;
      const orderTotalAmount: number = parseFloat(returnWithDetails?.order_total_amount.toString() || '0',);
      const totalRefundedAfterThis = refundedAmountSum + returnRefundAmount.toNumber();
      const isPartialRefund = returnRefundAmount.toNumber() == orderTotalAmount ? false :  totalRefundedAfterThis < orderTotalAmount ? true : false;

      console.debug("totalRefundedAfterThis", totalRefundedAfterThis)
      console.debug("refundedAmountSum", refundedAmountSum)
      console.debug("orderTotalAmount", orderTotalAmount)
      console.debug("getRefundSummary", JSON.stringify(totalRefundedInformation))

      const orderResult = await this.bcAgent.getAnOrder(orderId);
      let customerMessage = orderResult?.customer_message ? JSON.parse(orderResult.customer_message) : null;
      customerMessage = this.attributeHelper.constructOrderComments(customerMessage, "cancellationNotes", returnReason.toString())
      const paymentStatus = customerMessage?.paymentStatus;
      const refundInput = {
          qdfId: returnWithDetails.qdf_customer_id,
          cancellationNotes: returnReason.toString(),
          orderInfo:{
              orderId: bcOrderId,
              refundTotal: returnRefundAmount.toNumber(),
              paymentMethod: returnWithDetails.payment_method.toUpperCase(),
              isPartialRefund,
              paymentStatus,
              paymentProviderId: returnWithDetails.order_mrn,
              currencyCode: returnWithDetails.currency_code,
              orderResult
          },
          returnId,
          orderNotes: customerMessage,
          isCancellation: false
      } as RefundInterface
      
      await this.prisma.returns.update({
        where:{order_id: orderId, id: returnId},
        data:{qc_by: qcBy, qc_datetime: new Date(), staff_notes: notes ?? null},
      });

      console.log('refundInput', refundInput.orderInfo.paymentMethod.toLowerCase())

      let paymentResponse = null;
      let isError = true;
      let orderStatus: any = null;
            
      if (refundInput.orderInfo.paymentMethod.toLowerCase() === "dsd") {
        paymentResponse = await this.dsdRefundService.initiate(refundInput);
      } else if (refundInput.orderInfo.paymentMethod.toLowerCase() === "cpg") {
        paymentResponse = await this.cpfRefundService.initiate(refundInput);
      } else if (refundInput.orderInfo.paymentMethod.toLowerCase() === "paylater") {
        paymentResponse = await this.paylaterRefundService.initiate(refundInput);
      // } else if (refundInput.orderInfo.paymentMethod.toLowerCase() === "avios") {
      //   paymentResponse = await this.paylaterRefundService.initiate(refundInput);
      // } else if (refundInput.orderInfo.paymentMethod.toLowerCase() === "avios+cash") {
      //   paymentResponse = await this.paylaterRefundService.initiate(refundInput);
      } else {
        paymentResponse = {
          shortCode: "payment_method_not_allowed",
          message: `Incorrect payment method: ${refundInput.orderInfo.paymentMethod}`
        }
      }

      if (paymentResponse.shortCode === "refunded_successfully" || paymentResponse.shortCode === "order_cancelled") {
        isError = false;
      }

      if (paymentResponse?.updateOrderResponse) {
        const shortCode = paymentResponse.shortCode;
        if (shortCode === "refunded_successfully" || shortCode === "order_cancelled") {
          orderStatus = paymentResponse.updateOrderResponse.status;
        }

        if(paymentResponse.updateOrderResponse.status_id == BcOrderStatus.PARTIALLY_REFUNDED){
          const currentCustomerMessage = JSON.parse(paymentResponse.updateOrderResponse.customer_message);
          const refundedCount = currentCustomerMessage?.transactions.filter((t: { transactionStatus: string; }) => t.transactionStatus === "refunded").length;
          console.debug(`Refunded count: ${refundedCount}`, "RefundService");
          if(refundedCount >= 2){
            try {
              const webhookData = {
                  "producer": `stores/${orderResult.channel_id}`,
                  "hash":  await this.cryptoHelper.uniqueMrn(20, "QDFMW"),
                  "created_at": Date.now(),
                  "store_id": orderResult.channel_id,
                  "scope": "store/order/statusUpdated",
                  "data": {
                      "type": "order",
                      "id": paymentResponse.updateOrderResponse.id,
                      "status": {
                          "previous_status_id": orderResult.status_id,
                          "new_status_id": paymentResponse.updateOrderResponse.status_id,
                      }
                  }
              }
              console.debug("Webhook data for order status update", webhookData);
              const webhookResult = await this.dsd.dispatchWebhookNotification(webhookData)
              console.debug("Webhook dispatched for order status update", webhookResult);
            } catch (error) {
              console.error("Error dispatching webhook for order status update", error);
            }

          }
        }
      }

      response = {
        statusCode: paymentResponse?.statusCode ?? HttpStatus.OK,
        shortCode: paymentResponse?.shortCode ?? null,
        isError,
        message: paymentResponse?.message ?? "",
        error: paymentResponse?.error,
        data: {
          mrn: paymentResponse?.data?.mrn,
          status: orderStatus,
        }
      }
      
      console.log('paymentResponse', JSON.stringify(paymentResponse))

      if(response?.shortCode == 'order_already_refunded' || response?.shortCode == 'payment_method_not_allowed'){
        return response;
      }

      await this.prisma.returns.update({
        where: { id: returnId },
        data: { 
          return_status_id: response?.shortCode == 'refunded_successfully' ? ReturnStatus.REFUNDED : ReturnStatus.REFUND_FAILED,
          payment_status: response?.shortCode == 'refunded_successfully' ? "refunded" : response?.shortCode,
          refund_mrn: response?.shortCode == 'refunded_successfully' ? response?.data?.mrn : null
        },
      });

      if (response?.shortCode == 'refunded_successfully') {
        await this.prisma.returnItems.updateMany({
          where: { return_id: returnId },
          data: { is_refunded: true },
        });
      }

      return response;
    }catch(error){
      console.log("INITIATE REFUND ERROR", error)
      if(error instanceof Prisma.PrismaClientKnownRequestError){
        if (error.code === 'P2025') {
          throw new NotFoundException({
            shortCode: 'record_not_found',
            message: 'Record not found, check returnId and orderId',
            error
          });
        }
      }
      if(error?.response){
        throw new HttpException({message: error?.response?.message, error}, HttpStatus.UNPROCESSABLE_ENTITY)
      }
      throw new HttpException({message: "Some thing went wrong", error}, HttpStatus.UNPROCESSABLE_ENTITY)
    }
  }

  async transformReturnItems(returnData: any): Promise<{ items: any[]; }> {
    return {
      items: returnData.return_items.map((item: any) => ({
        item_type: 'PRODUCT',
        item_id: item.bc_order_item_id,
        quantity: item.return_quantity,
        reason: item.return_reason,
      })),
    };
  }

  async getRefundSummary(orderId: number): Promise<RefundSummaryDto> {
    try {
      // Fetch returns first
      const returns = await this.prisma.returns.findMany({
        where: {
          order_id: orderId,
          return_status_id: ReturnStatus.REFUNDED,
        },
        select: {
          id: true,
          refund_amount: true,
        },
      });

      if (returns.length === 0) {
        return {
          totalReturnRefund: 0,
          productRefunds: [],
        };
      }

      // Get return IDs for fetching return items
      const returnIds = returns.map((ret) => ret.id);

      // Fetch return items based on return IDs
      const returnItems = await this.prisma.returnItems.findMany({
        where: {
          return_id: { in: returnIds },
          is_refunded: true,
        },
        select: {
          bc_product_id: true,
          refund_amount: true,
          return_quantity: true,
          bc_order_item_id: true,
        },
      });

      // console.log("returnItems", returnItems)

      // Aggregate total return refund
      const totalReturnRefunded = returns.reduce( (acc, ret) => acc.plus(ret.refund_amount), new Prisma.Decimal(0));

      // Aggregate product-level refunds and quantities
      const productRefundsMap = new Map<number, { totalRefund: Prisma.Decimal; totalRefundQuantity: number; orderItemId: number }>();

      returnItems.forEach((item) => {
        if (!productRefundsMap.has(item.bc_product_id)) {
          productRefundsMap.set(item.bc_product_id, {
            totalRefund: new Prisma.Decimal(0),
            totalRefundQuantity: 0,
            orderItemId: item.bc_order_item_id,
          });
        }
        const productData = productRefundsMap.get(item.bc_product_id);
        productData.totalRefund = productData.totalRefund.plus(item.refund_amount);
        productData.totalRefundQuantity += item.return_quantity || 0;
      });

      // Convert map to DTO array
      const productRefundsResult: ProductRefundDto[] = Array.from(productRefundsMap.entries()).map(
        ([productId, data]) => ({
          productId,
          totalRefund: data.totalRefund.toNumber(),
          totalRefundQuantity: data.totalRefundQuantity,
          orderItemId: data.orderItemId,
        })
      );

      return {
        totalReturnRefund: totalReturnRefunded.toNumber(),
        productRefunds: productRefundsResult,
      };
    } catch (error) {
      console.error("Error fetching refund summary:", error);
      throw new InternalServerErrorException("Failed to retrieve refund summary");
    }
  }
}