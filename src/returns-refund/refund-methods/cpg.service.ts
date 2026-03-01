/* eslint-disable @typescript-eslint/no-unused-vars */
import { HttpStatus, Injectable, Logger, Scope } from '@nestjs/common';
import { BcAgentService } from '../../bc-agent/bc-agent.service';
import { BcOrderStatus } from '../../bc-agent/enum/bc-order-status.enum';
import { BcPaymentStatus } from '../../bc-agent/enum/bc-payment-status.enum';
import { ConfigService } from '@nestjs/config';
import { CpgService } from '../../cpg/cpg.service';
import { AttributeHelpers } from 'src/common/utils/attribute.helpers';
import { DateHelper } from 'src/common/utils/date.helpers';
import { PrismaService } from 'src/prisma/prisma.service';
import { RefundInterface } from '../interfaces/return-refund.interface';
@Injectable({scope: Scope.REQUEST})
export class CpgRefundService {

    private readonly environment: string;
    private readonly logger = new Logger(CpgRefundService.name);

    constructor(
        private readonly bcAgent:BcAgentService,
        config:ConfigService,
        private readonly cpgService:CpgService,
        private readonly attributeHelper: AttributeHelpers,
        private readonly dateHelper:DateHelper,
        private readonly prisma: PrismaService
    ){
        this.environment = config.get('NODE_ENV');
    }

    async initiate(refundInput: RefundInterface){
        const {orderInfo, orderNotes, isCancellation, cancellationNotes} = refundInput;
        console.log("CPG ENTER")

        const refundAmount = orderInfo.refundTotal;
        const transactionDate = this.dateHelper.formatDate(new Date(), 'dd/MM/yyyy HH:mm:ss');
        let transactionStatus: any = BcPaymentStatus.REFUND_FAILED;
        let customerMessage = orderNotes;

        if(isCancellation){
            const checkRefund = await this.prisma.apiLog.findFirst({
                where:{
                    entity: "CPG",
                    reference_id: orderInfo.paymentProviderId,
                    payload_name: "refund_initiation",
                    response_payload: null
                }
            })
    
            if(checkRefund){
                return {
                    statusCode: HttpStatus.OK,
                    shortCode: "refund_already_inprogress",
                    message: "Refund is already initiated and still it in-progress check the customer support team",
                    updateOrderResponse: null
                }
            }
        }

        const refundInitiationInput = {
            mrn: orderInfo.paymentProviderId,
            refundAmount,
            cancellationNotes : (cancellationNotes) ?? "",
            currencyCode: orderInfo.currencyCode,
            orderId: orderInfo.orderId
        };

        console.log("refundInput", JSON.stringify(refundInitiationInput))
        const { refundResponses } = await this.cpgService.refundInitiation(refundInitiationInput);
        
        let transactionInfo: {
            mrn: string;
            refundAmount: number;
            transactionDate: string;
            transactionStatus: any;
            paymentMethod: string;
            refundStatus?: any;
            refundId?: any;       
            transactionErrorInfo?: string | null;
            returnId?: any;
        } = {
            mrn: orderInfo.paymentProviderId,
            refundAmount,
            transactionDate,
            transactionStatus: `${transactionStatus} || order_refund_intiation_failed`,
            paymentMethod: orderInfo.paymentMethod.toUpperCase(),
            transactionErrorInfo: refundResponses?.[0]?.errors[0]?.shortMessage || null,
            returnId: refundInput?.returnId ?? null
        };

        console.log("refundResponses", JSON.stringify(refundResponses))

        if (!refundResponses || refundResponses?.[0].errors.length > 0) {
            customerMessage = this.attributeHelper.constructOrderComments(customerMessage, "transactions", transactionInfo)
            const body = {customer_message: JSON.stringify(customerMessage)};
            return {
                statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
                shortCode: "refund_intiation_failed",
                message: refundResponses?.[0]?.errors?.[0]?.shortMessage,
                error: refundResponses?.[0]?.errors,
                updateOrderResponse: await this.bcAgent.updateOrder(orderInfo.orderId, body)
            }
        }

        this.prisma.paymentTransactionRecords.update({where:{bc_order_id: orderInfo.orderId, mrn_number: orderInfo.paymentProviderId}, data: {status: "refund_initated"} }).catch(error => console.error('Error saving Payment Transaction Record:', {errorCode: error.code, error: error.meta}));
        
        const [cpgMrnInfo] = await Promise.all([
            this.cpgService.fetchMrnInfo(orderInfo.paymentProviderId)
        ]);

        const refundApprovalInput = {
            mrn: orderInfo.paymentProviderId,
            refundId: refundResponses?.[0].refundId,
            orderId: orderInfo.orderId,
            correlationId: cpgMrnInfo.correlationId,
            refundAmount,
            currencyCode: orderInfo.currencyCode,
            remarks: "Order refund initiated by QDFMW",
        };
        
        const refundapprovalRes:any = await this.cpgService.refundApproval(refundApprovalInput);
        console.log("refundapprovalRes", refundapprovalRes)
        
        if(refundapprovalRes?.saveStatus !== 'Y'){
            transactionInfo.transactionErrorInfo = refundapprovalRes
            transactionInfo.transactionStatus = `${transactionStatus} || order_refund_approval_failed`;

            this.prisma.paymentTransactionRecords.update({where:{bc_order_id: orderInfo.orderId, mrn_number: orderInfo.paymentProviderId}, data: {status: "refunded_initiated"} }).catch(error => console.error('Error saving Payment Transaction Record:', {errorCode: error.code, error: error.meta}));

            customerMessage = this.attributeHelper.constructOrderComments(customerMessage, "transactions", transactionInfo)
            const body = {customer_message: JSON.stringify(customerMessage)};
            
            return {
                shortCode: "refund_approval_failed",
                message: refundapprovalRes?.errorDetails ?? "Refund approval failed",
                error: refundapprovalRes,
                updateOrderResponse: await this.bcAgent.updateOrder(orderInfo.orderId, body)
            }
        }

        transactionStatus = BcPaymentStatus.REFUNDED

        this.prisma.paymentTransactionRecords.update({where:{bc_order_id: orderInfo.orderId, mrn_number: orderInfo.paymentProviderId}, data: {status: "refunded"} }).catch(error => console.error('Error saving Payment Transaction Record:', {errorCode: error.code, error: error.meta}));

        customerMessage = this.attributeHelper.constructOrderComments(customerMessage, "paymentStatus", orderInfo?.isPartialRefund ? BcPaymentStatus.PARTIALLY_REFUNDED : BcPaymentStatus.REFUNDED)

        transactionInfo.transactionStatus = transactionStatus;
        transactionInfo.refundId = refundResponses?.[0].refundId
        transactionInfo.refundStatus = refundResponses?.[0].refundStatus
        
        // Destructure cpgMrnInfo while excluding correlationId
        const { correlationId, ...filteredMrnInfo } = cpgMrnInfo;
        const transactionDetails = { ...transactionInfo, ...filteredMrnInfo };
        customerMessage = this.attributeHelper.constructOrderComments(customerMessage, "transactions", transactionDetails)
        
        return {
            shortCode: "refunded_successfully",
            message: "Refunded successfully",
            data: {
                mrn: orderInfo.paymentProviderId
            },            
            updateOrderResponse: await this.bcAgent.updateOrder(orderInfo.orderId, {status_id: orderInfo?.isPartialRefund ? BcOrderStatus.PARTIALLY_REFUNDED : BcOrderStatus.REFUNDED, customer_message: JSON.stringify(customerMessage)})
        }
    }
}