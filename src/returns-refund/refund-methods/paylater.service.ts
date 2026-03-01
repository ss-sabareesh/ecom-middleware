/* eslint-disable @typescript-eslint/no-unused-vars */
import { Injectable, Logger, Scope } from '@nestjs/common';
import { BcAgentService } from '../../bc-agent/bc-agent.service';
import { BcOrderStatus } from '../../bc-agent/enum/bc-order-status.enum';
import { ConfigService } from '@nestjs/config';
import { RefundInterface } from '../interfaces/return-refund.interface';

@Injectable({scope: Scope.REQUEST})
export class PaylaterRefundService {

    private environment: string;
    private readonly logger = new Logger(PaylaterRefundService.name);

    constructor(
        private bcAgent:BcAgentService,
        config:ConfigService,
    ){
        this.environment = config.get('NODE_ENV');
    }

    async initiate(refundInput: RefundInterface){
        const orderBody =  {status_id: BcOrderStatus.CANCELLED, customer_message: JSON.stringify(refundInput.orderNotes)}        
        return {
            message:"order_cancelled",
            updateOrderResponse: await this.bcAgent.updateOrder(refundInput.orderInfo.orderId, orderBody)
        }
    }
}