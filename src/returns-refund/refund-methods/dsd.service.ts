/* eslint-disable @typescript-eslint/no-unused-vars */
import { HttpStatus, Injectable, Logger, Scope } from '@nestjs/common';
import { BcAgentService } from '../../bc-agent/bc-agent.service';
import { BcOrderStatus } from '../../bc-agent/enum/bc-order-status.enum';
import { BcPaymentStatus } from '../../bc-agent/enum/bc-payment-status.enum';
import { DsdService } from '../../dsd/dsd.service';
import { ConfigService } from '@nestjs/config';
import { AttributeHelpers } from 'src/common/utils/attribute.helpers';
import { RefundInterface } from '../interfaces/return-refund.interface';
@Injectable({scope: Scope.REQUEST})
export class DsdRefundService {

    private readonly environment: string;
    private readonly logger = new Logger(DsdRefundService.name);

    constructor(
        private readonly bcAgent:BcAgentService,
        private readonly dsd:DsdService,
        config:ConfigService,
        private readonly attributeHelper: AttributeHelpers,
    ){
        this.environment = config.get('NODE_ENV');
    }

    async initiate(refundInput: RefundInterface){
        const {orderInfo, orderNotes} = refundInput;
        let customerMessage = orderNotes;            

        if (orderInfo.paymentStatus === BcPaymentStatus.PAID || orderInfo.paymentStatus === BcPaymentStatus.PARTIALLY_REFUNDED) {
            const result = await this.dsd.updateStaffBalance(refundInput.qdfId, { orderId: orderInfo.orderId, amount: orderInfo.refundTotal}, "R");
            if (result.response?.code === 1) {
                customerMessage = this.attributeHelper.constructOrderComments(customerMessage, "paymentStatus", orderInfo?.isPartialRefund ? BcPaymentStatus.PARTIALLY_REFUNDED : BcPaymentStatus.REFUNDED)

                const transactionInfo = {
                    mrn: result.uniqueId,
                    refundAmount: result.orderAmount,
                    transactionDate: result.transactionDate,
                    paymentMethod: orderInfo.paymentMethod.toUpperCase(),
                    transactionStatus: BcPaymentStatus.REFUNDED,
                    returnId: refundInput?.returnId ?? null
                };

                customerMessage = this.attributeHelper.constructOrderComments(customerMessage, "transactions", transactionInfo)

                const orderBody: { customer_message: any; status_id?: number } = { customer_message: JSON.stringify(customerMessage), status_id: orderInfo?.isPartialRefund ? BcOrderStatus.PARTIALLY_REFUNDED :BcOrderStatus.REFUNDED};

                console.log(`DSD orderBody`, orderBody)

                return {
                    shortCode: "refunded_successfully",
                    message: "Refund initiated successfully",
                    data: {
                        mrn: result.uniqueId
                    },
                    updateOrderResponse: await this.bcAgent.updateOrder(orderInfo.orderId, orderBody)
                }
            } else {
                return { 
                    statusCode: HttpStatus.CONFLICT, 
                    shortCode: "refund_failed",
                    message: result?.response?.Message ?? "Refund failed",
                    error: result?.response
                };
            }
        }
        
        if (orderInfo.paymentStatus === BcPaymentStatus.PENDING) {
            return {
                statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
                shortCode: "refund_not_allowed",
                message: "The order is not still paid",
                updateOrderResponse: await this.bcAgent.updateOrder(orderInfo.orderId, {customer_message: JSON.stringify(customerMessage)})
            }          
        }

        return { statusCode: HttpStatus.OK, shortCode: "order_already_refunded", message:"Order is canceled / refunded already", updateOrderResponse: null};
    }
}