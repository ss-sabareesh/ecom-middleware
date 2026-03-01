import { HttpException, Injectable, Logger } from '@nestjs/common';
import { BcAgentService } from 'src/bc-agent/bc-agent.service';
import { BcOrderStatus } from 'src/bc-agent/enum/bc-order-status.enum';
import { CpgService } from 'src/cpg/cpg.service';
import { PrismaService } from 'src/prisma/prisma.service';
import { DateHelper } from 'src/common/utils/date.helpers';
import { BcPaymentStatus } from 'src/bc-agent/enum/bc-payment-status.enum';
import { ConfigService } from '@nestjs/config';
import { OrdersService } from 'src/orders/orders.service';
import { CpgRefundService } from 'src/returns-refund/refund-methods/cpg.service';
import { RefundInterface } from 'src/returns-refund/interfaces/return-refund.interface';

@Injectable()
export class PaymentTransactionsService {
  private readonly logger = new Logger(PaymentTransactionsService.name);
  constructor(
      private readonly prisma: PrismaService,
      private readonly cpgService:CpgService,
      private readonly bcAgent: BcAgentService,
      private readonly dateHelper:DateHelper,
      private readonly config: ConfigService,
      private readonly orderService:OrdersService,
      private readonly cpfRefundService: CpgRefundService
  ){}

  async transactionCheck() {
    try {
      this.logger.debug("transactionCheck service start")
      const cronLogResponse = await this.prisma.cronJobLog.create({data: {cronjob_name: "transaction_check", start_time: new Date()}})
      const recentTransactions = await this.getRecentTransactions();
  
      if (recentTransactions.length === 0) {
        this.logger.error(`transactionCheck service end - No transaction to process: ${JSON.stringify(recentTransactions)}`)
        await this.prisma.cronJobLog.update({where: {id: cronLogResponse.id}, data:{end_time: new Date(), message: JSON.stringify({message: "No transactions", res: recentTransactions})}})
        return { message: "No transaction to process" };
      }
  
      for (const transaction of recentTransactions) {
        try {
          await this.handleTransaction(transaction);
        } catch (error) {
          this.logger.error(`Error handling transaction with orderId ${transaction.bc_order_id}:`, error);
        }
      }
  
      this.logger.debug("transactionCheck service end")
      await this.prisma.cronJobLog.update({where: {id: cronLogResponse.id}, data:{end_time: new Date()}})
  
      return recentTransactions;
    } catch (error) {
        throw new HttpException(error.message, error.status)
    }
  }

  private async getRecentTransactions() {
    const bufferInMinutes = this.config.get("TRANSACTION_CHECK_BUFFER_IN_MINUTES") ?? 5
    const endDate = new Date(Date.now() - bufferInMinutes * 60 * 1000);
    this.logger.debug(`Date filter FROM ${new Date(Date.now())} TO ${endDate}`);
    return await this.prisma.paymentTransactionRecords.findMany({
      where: {
        created_at: { lte: endDate },
        payment_method: "CPG",
        status: { in: ['initiated', 'authorized'] },
      },
      orderBy: { created_at: 'desc' },
    });
  }

  private async handleTransaction(transaction: HandleTransaction) {
    const { payment_method: paymentMethod } = transaction;
    if (paymentMethod.toLowerCase() !== 'cpg') return;
    await this.handleCpgTransaction(transaction)

  }

  private async handleCpgTransaction(transaction: HandleTransaction) {
    const { mrn_number: mrnNumber, bc_order_id: orderId, payment_method: paymentMethod, status: transactionStatus } = transaction;

    const mrnInfo = await this.cpgService.fetchMrnInfo(mrnNumber);
    console.log(mrnInfo)
    const mrnStatus = mrnInfo?.cpgStatus?.toLowerCase() ?? null;
    const gatewayCorrelationId = mrnInfo?.correlationId;
    this.logger.debug(`mrnInfo:- ${mrnNumber} || ${mrnStatus}`)
    
    if (!mrnInfo) {
      this.logger.debug(`markAsAbandoned():- ${mrnNumber}`)
      await this.markAsAbandoned(orderId, mrnNumber);
      return;
    }

    if(mrnInfo && mrnStatus != 'aut' && mrnStatus != 'set'){
      this.logger.debug(`markAsMrnStatus():- ${mrnNumber}`)
      await this.markAsMrnStatus(orderId, mrnNumber, mrnStatus);
      return;
    }

    const orderResponse =  await this.bcAgent.getAnOrder(orderId);
    if (!orderResponse) {
      this.logger.error(`Order not found for orderId: ${orderId}`);
      await this.markAsAbandoned(orderId, mrnNumber);
      return;
    }

    try {
      // The status is set to AWAITING_PAYMENT if the order is incomplete status only to check the inventory
      if(orderResponse?.status_id == BcOrderStatus.INCOMPLETE){
        await this.bcAgent.updateOrder(orderId, {status_id: BcOrderStatus.AWAITING_PAYMENT});
      }
    } catch (error) {
      // If the order throw error as "Quantities of one or more products are out of stock or did not meet quantity requirements." 
      // Then we need to handle the reversal or refund because some products are out of stock
      if(error.response.length > 0){
        if(error?.response?.[0]?.message == "Quantities of one or more products are out of stock or did not meet quantity requirements."){
          if (mrnStatus === 'aut') {
            this.logger.debug(`handleReversal():- ${mrnNumber}`)
            await this.handleReversal(transaction, mrnInfo)
          }

          if (mrnStatus === 'set') {
            this.logger.debug(`handleRefund():- ${mrnNumber}`)
            await this.handleRefund(transaction);
          }
        }
      }else{
        this.logger.error(`Error updating order status for orderId ${orderId}:`, error);
      }
      return;
    }

    if (transactionStatus === 'initiated' || transactionStatus === 'authorized') {
      if (mrnStatus === 'aut') {
        this.logger.debug(`processCpgSuccessOrder():- ${mrnNumber}`)
        await this.processCpgSuccessOrder(orderId, gatewayCorrelationId);
      }

      if (mrnStatus === 'set') {
        if(orderResponse && orderResponse?.status_id != BcOrderStatus.AWAITING_FULFILLMENT){
          const transactionDate = this.dateHelper.formatDate(orderResponse.date_created, 'yyyy-MM-dd hh:mm:ss');
          let customerMessage = JSON.parse(orderResponse.customer_message);
          
          let isPaidTransationRecorded = false;
          if(customerMessage?.paymentStatus === BcPaymentStatus.PAID){
            this.logger.debug(`Payment already marked as paid for orderId: ${orderId}`);
            if(Array.isArray(customerMessage?.transactions) && customerMessage.transactions.length > 0){
              for (const transaction of customerMessage.transactions) {
                if (transaction.mrn === mrnNumber && transaction.transactionStatus === BcPaymentStatus.PAID) {
                  isPaidTransationRecorded = true;
                  this.logger.debug(`Transaction already exists for MRN: ${mrnNumber} in orderId: ${orderId}`);
                  return;
                }
              }
            }
          }

          if(!isPaidTransationRecorded){
            let transactionDetails = null;
            const transactionInfo = {
              mrn: mrnNumber,
              orderAmount: orderResponse.total_inc_tax,
              transactionDate,
              transactionStatus: BcPaymentStatus.PAID,
              paymentMethod: paymentMethod.toUpperCase(),
              transactionRecordedOn: this.dateHelper.formatDate(new Date(), 'yyyy-MM-dd hh:mm:ss')
            }

            const { correlationId, ...filteredMrnInfo } = mrnInfo;
            transactionDetails = { ...transactionInfo, ...filteredMrnInfo };
            
            customerMessage = this.cpgService.updateCustomerMessage(customerMessage, transactionDetails, BcPaymentStatus.PAID);

            const updateParam = {
              customer_message: JSON.stringify(customerMessage),
              status_id: BcOrderStatus.AWAITING_FULFILLMENT
            };

            await this.bcAgent.updateOrder(orderId, updateParam);
          }
        }

        await this.markAsPaid(orderId, mrnNumber);
      }
    };
  }

  private async markAsAbandoned(orderId: number, mrnNumber: string) {
    try {
      await this.prisma.paymentTransactionRecords.update({
        where: { bc_order_id: orderId, mrn_number: mrnNumber },
        data: { status: 'abandoned' },
      });
    } catch (error) {
      console.error('Error updating transaction to abandoned:', error);
    }
  }

  private async markAsMrnStatus(orderId: number, mrnNumber: string, status: string) {
    try {
      await this.prisma.paymentTransactionRecords.update({
        where: { bc_order_id: orderId, mrn_number: mrnNumber },
        data: { status: `mrn-${status}` },
      });
    } catch (error) {
      console.error('Error updating transaction to abandoned:', error);
    }
  }

  private async markAsPaid(orderId: number, mrnNumber: string) {
    try {
      await this.prisma.paymentTransactionRecords.update({
        where: { bc_order_id: orderId, mrn_number: mrnNumber },
        data: { status: BcPaymentStatus.PAID },
      });
    } catch (error) {
      console.error('Error updating transaction to Paid:', error);
    }
  }

  private async processCpgSuccessOrder(orderId: number, gatewayCorrelationId?: string) {
    await this.cpgService.processOrder(
      { responseType: 'success', orderId, errorMsg: '' },
      { gatewayCorrelationId }
    );
  }

  private async handleReversal(transaction: HandleTransaction, mrnInfo: { cardNumber?: any; cardType?: any; authCode?: any; name?: any; cpgStatus?: any; correlationId: any; expiry?: { month: any; year: any; }; }){
    const { mrn_number: mrnNumber, bc_order_id: orderId, amount, payment_method:paymentMethod } = transaction;
    const gatewayCorrelationId = mrnInfo?.correlationId;
    const transactionDate = this.dateHelper.formatDate(new Date(), 'yyyy-MM-dd hh:mm:ss');        
    const { reversalResult } = await this.cpgService.handleReversal(gatewayCorrelationId, amount, mrnNumber);
    const orderResponse =  await this.bcAgent.getAnOrder(orderId);
    let customerMessage = JSON.parse(orderResponse.customer_message);
    let paymentStatus = reversalResult ? BcPaymentStatus.REVERSED : BcPaymentStatus.REVERSAL_FAILED

    this.prisma.paymentTransactionRecords.update({where:{bc_order_id: orderId, mrn_number: mrnNumber}, data:{status: paymentStatus}}).catch(error => console.error('Error saving Payment Transaction Record:', error));

    let transactionDetails = null;
    let transactionInfo = {
      mrn: mrnNumber,
      orderAmount: amount,
      transactionDate,
      transactionStatus: paymentStatus,
      paymentMethod: paymentMethod.toUpperCase()
    }

    if (mrnInfo) {
        const { correlationId, ...filteredMrnInfo } = mrnInfo;
        transactionDetails = { ...transactionInfo, ...filteredMrnInfo };
    } else {
        transactionDetails = { ...transactionInfo };
    }

    customerMessage = this.cpgService.updateCustomerMessage(customerMessage, transactionDetails, paymentStatus);

    const updateParam = {
      customer_message: JSON.stringify(customerMessage),
    };

    await this.bcAgent.updateOrder(orderId, updateParam);
  }

  private async handleRefund(transaction: HandleTransaction){
    const { bc_order_id: orderId } = transaction;
    const orderResponse =  await this.bcAgent.getAnOrder(orderId);
    let customerMessage = JSON.parse(orderResponse.customer_message);
    const refundInput = {
        qdfId: customerMessage?.staffId ?? customerMessage?.customerId,
        cancellationNotes: "Order cancelled by CRON job",
        orderInfo:{
            orderId: orderResponse?.id,
            refundTotal: orderResponse.total_inc_tax,
            paymentMethod: orderResponse.payment_method.toUpperCase(),
            isPartialRefund: false,
            paymentStatus: customerMessage?.paymentStatus,
            paymentProviderId: orderResponse?.payment_provider_id,
            currencyCode: orderResponse?.currency_code,
            orderResult: orderResponse
        },
        orderNotes: customerMessage,
        isCancellation: true
    } as RefundInterface
    await this.cpfRefundService.initiate(refundInput);
    // await this.orderService.handleCpgCancellation(orderResponse, customerMessage, "")
  }
}

interface HandleTransaction{
  id: number; 
  bc_order_id: number; 
  mrn_number: string; 
  session_id: string | null; 
  amount: string | null; 
  payment_method: string; 
  status: string; 
  created_at: Date;  
}