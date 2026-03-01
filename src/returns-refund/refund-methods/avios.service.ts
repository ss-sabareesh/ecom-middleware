/* eslint-disable @typescript-eslint/no-unused-vars */
import { HttpStatus, Injectable, Logger, Scope } from '@nestjs/common';
import { BcAgentService } from '../../bc-agent/bc-agent.service';
import { BcOrderStatus } from '../../bc-agent/enum/bc-order-status.enum';
import { BcPaymentStatus } from '../../bc-agent/enum/bc-payment-status.enum';
import { ConfigService } from '@nestjs/config';
import { AttributeHelpers } from 'src/common/utils/attribute.helpers';
import { DateHelper } from 'src/common/utils/date.helpers';
import { PrismaService } from 'src/prisma/prisma.service';
import { RefundInterface } from '../interfaces/return-refund.interface';
import { TransactionService } from '../../avios/transaction/transaction.service';
import { CryptoHelpers } from 'src/common/utils/crypto.helpers';
import { PaymentMethods } from 'src/bc-agent/enum/payment-methods.enum';

@Injectable({scope: Scope.REQUEST})
export class AviosRefundService {
    private readonly refundClientId: string;
    private readonly logger = new Logger(AviosRefundService.name);

    constructor(
        private readonly bcAgent:BcAgentService,
        config:ConfigService,
        private readonly attributeHelper: AttributeHelpers,
        private readonly dateHelper:DateHelper,
        private readonly prisma: PrismaService,
        private readonly transactionService: TransactionService,
        private readonly cryptoHelper: CryptoHelpers,
    ){
        this.refundClientId = config.get('AVIOS_REFUND_CLIENT_ID');
    }

    async initiate(refundInput: RefundInterface){
        this.logger.log("AVIOS REFUND ENTER")
        const {orderInfo, orderNotes, isFailureRefund} = refundInput;
        this.logger.log("Refund Input", JSON.stringify(refundInput))

        const refundAmount = orderInfo.refundTotal;
        const paymentProviderId = orderInfo.paymentProviderId;
        const bcOrderId = orderInfo.orderId;
        const transactionDate = this.dateHelper.formatDate(new Date(), 'dd/MM/yyyy HH:mm:ss');
        let transactionStatus: any = BcPaymentStatus.REFUND_FAILED;
        let customerMessage = orderNotes;

        const aviosPaymentTransaction = await this.prisma.paymentTransactionRecords.findUnique({
            where: {
                bc_order_id: bcOrderId,
                mrn_number: paymentProviderId,
                payment_method: "AVIOS",
            },
        });

        this.logger.log("aviosPaymentTransaction", JSON.stringify(aviosPaymentTransaction))

        if (!aviosPaymentTransaction) {
            this.logger.error(`No AVIOS payment transaction found for order ID: ${bcOrderId} with payment provider ID: ${paymentProviderId}`);
            return {
                statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
                shortCode: "avios_payment_not_found",
                message: `No AVIOS payment transaction found for order ID: ${bcOrderId} with payment provider ID: ${paymentProviderId}`,
                isError: true,
                error: null,
            };
        }

        if (aviosPaymentTransaction?.status !== BcPaymentStatus.PAID && aviosPaymentTransaction?.status !== BcPaymentStatus.REFUND_FAILED && aviosPaymentTransaction?.status !== BcPaymentStatus.PARTIALLY_REFUNDED) {
            this.logger.error(
                `AVIOS payment transaction for order ID: ${bcOrderId} with payment provider ID: ${paymentProviderId} is not eligible for refund. Current status: ${aviosPaymentTransaction?.status}`
            );

            return {
            statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
            shortCode: "avios_payment_not_eligible_for_refund",
            message: `AVIOS payment transaction is not eligible for refund for order ID: ${bcOrderId} with payment provider ID: ${paymentProviderId}.`,
            isError: true,
            error: null,
            };
        }        

        const actualTransactionAmount = parseInt(aviosPaymentTransaction?.amount) ?? 0;
        this.logger.log(`actualTransactionAmount: ${actualTransactionAmount}, DB Total Amount: ${refundAmount}`)
        
        if(actualTransactionAmount != 0 && refundAmount > actualTransactionAmount){
            return {
                statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
                shortCode: "refund_exceeds_order_amount",
                message: `Refund amount cannot exceed the original transaction amount. Actual transaction amount: ${actualTransactionAmount}, Refund amount requested: ${refundAmount}`,
                isError: true,
                error: null,
            };            
        }

        const partnerRefundTransactionId = await this.cryptoHelper.uniqueMrn(15, `AV${bcOrderId}`);

        let transactionInfo = {
            mrn: orderInfo.paymentProviderId,
            refundAmount,
            transactionDate,
            transactionStatus: `${transactionStatus} || avios_refund_intiation_failed`,
            paymentMethod: PaymentMethods.AVIOS,
            transactionErrorInfo: null,
            returnId: null,
            refundTransactionId: null
        }

        this.logger.log("transactionInfo", JSON.stringify(transactionInfo))

        const refundCurrencyInput = {
            transactionId: aviosPaymentTransaction.session_id,
            clientId: this.refundClientId,
            currencyCode: "QMILES",
            currencyValue: refundAmount,
            partnerReferenceId: paymentProviderId,
            partnerRefundTransactionId
        }

        this.logger.log("refundCurrencyInput", JSON.stringify(refundCurrencyInput))        
        
        const refundTransaction = await this.transactionService.refundCurrency(refundCurrencyInput, bcOrderId);

        this.logger.log("refundCurrencyOutput", JSON.stringify(refundTransaction))
        const responseData = refundTransaction?.responseData || null;
        if(!refundTransaction?.isError){
            transactionStatus = BcPaymentStatus.REFUNDED;
            transactionInfo.transactionStatus = transactionStatus;
            transactionInfo.refundTransactionId = refundTransaction?.refundTransactionId;
        }else{
            transactionInfo.transactionStatus = `${transactionStatus} || avios_refund_failed`;
            transactionInfo.transactionErrorInfo = `${responseData?.errorObject[0]?.errorName} || ${this.mapErrors(responseData?.errorObject[0]?.errorName)?.description}`;
        }

        await this.prisma.paymentTransactionRecords.update({where:{bc_order_id: orderInfo.orderId, mrn_number: orderInfo.paymentProviderId}, data: {status: transactionStatus} }).catch(error => console.error('Error saving Payment Transaction Record:', {errorCode: error.code, error: error.meta}));

        customerMessage = this.attributeHelper.constructOrderComments(customerMessage, "transactions", transactionInfo)
        const input = {
            customer_message: JSON.stringify(customerMessage),
            ...(orderInfo.paymentMethod.toLowerCase() == "avios"  && 
                !refundTransaction?.isError && 
                !isFailureRefund && {
                status_id: orderInfo?.isPartialRefund
                ? BcOrderStatus.PARTIALLY_REFUNDED
                : BcOrderStatus.REFUNDED,
            }),            
        };

        this.logger.log("bcInput", JSON.stringify(input))

        let error = null;
        if (refundTransaction?.isError) {
            const errorMapping = this.mapErrors(responseData?.errorObject[0]?.errorName);
            const errorObject = responseData?.errorObject ? responseData.errorObject[0] : null;
            const hasMappedError = errorMapping?.description != null && errorMapping?.statusCode != null;
            error = {
                description: hasMappedError ? errorMapping.description : errorObject?.errorDescription || "Unknown error occurred during AVIOS refund",
                errorName: errorObject?.errorName,
                errorCategory: errorObject?.errorCategory,
                statusCode: refundTransaction.statusCode || HttpStatus.BAD_REQUEST,
            }
        }

        return{
            shortCode: !refundTransaction?.isError ? "refunded_successfully" : "refund_failed",
            message: !refundTransaction?.isError ? "Refunded successfully" : "Refund Failed",
            error,
            data: {
                mrn: orderInfo.paymentProviderId
            },
            updateOrderResponse: await this.bcAgent.updateOrder(bcOrderId, input)
        }
    }

    private mapErrors(errorName: string): { description: string; statusCode: number } {
        const errorMap: Record<string, { description: string; statusCode: number }> = {
            "UVS_524": {
                description: "Authorization token is expired",
                statusCode: HttpStatus.UNAUTHORIZED,
            },
            "AUTH_TOKEN_MISSING": {
                description: "Access denied. No authorization token found in request headers",
                statusCode: HttpStatus.UNAUTHORIZED,
            },
            "FFP_FFP_CID_MDT": {
                description: "Customer Profile Id is mandatory",
                statusCode: HttpStatus.UNAUTHORIZED,
            },
            "FFP_GEN_CPID_INVL": {
                description: "Customer Profile id not same as logged in token",
                statusCode: HttpStatus.UNAUTHORIZED,
            },
            "FFP_REDEEM_TXN_ID_MDT": {
                description: "Redemption transaction id is mandatory",
                statusCode: HttpStatus.UNAUTHORIZED,
            },
            "FFP_REDEEM_TXN_ID_INV": {
                description: "Redemption transaction id is invalid",
                statusCode: HttpStatus.UNAUTHORIZED,
            },
            "FFP_PTNR_TXN_ID_MDT": {
                description: "Partner transaction id is mandatory",
                statusCode: HttpStatus.UNAUTHORIZED,
            },
            "FFP_PTNR_TXN_ID_INV": {
                description: "Partner transaction id is invalid",
                statusCode: HttpStatus.UNAUTHORIZED,
            },
            "FFP_PTNR_RTXN_ID_MDT": {
                description: "Partner refund transaction id is mandatory",
                statusCode: HttpStatus.UNAUTHORIZED,
            },
            "FFP_PTNR_RTXN_ID_INV": {
                description: "Partner refund transaction id is invalid",
                statusCode: HttpStatus.UNAUTHORIZED,
            },
            "FFP_FFP_FFCC_INVALID_MDT": {
                description: "Ffp currency code is mandatory",
                statusCode: HttpStatus.UNAUTHORIZED,
            },
            "FFP_FFP_FFCC_INVALID_INV": {
                description: "Ffp currency code is invalid",
                statusCode: HttpStatus.UNAUTHORIZED,
            },
            "FFP_FFP_FFCV_MDT": {
                description: "Ffp currency value is mandatory",
                statusCode: HttpStatus.UNAUTHORIZED,
            },
            "FFP_FFP_FFCV_INV": {
                description: "Ffp currency value is invalid",
                statusCode: HttpStatus.UNAUTHORIZED,
            },
            "FFP_PTNR_REF_AM_INV": {
                description: "Sum of total refund amount to greater than original transaction amount",
                statusCode: HttpStatus.UNAUTHORIZED,
            },
            "FFP_PTNR_REF_DATA_INSER_ERR": {
                description: "Not able to insert ls redemption refund table data",
                statusCode: HttpStatus.UNAUTHORIZED,
            },
            "FFP_PTNR_REF_FAILED": {
                description: "Not able to refund amount",
                statusCode: HttpStatus.UNAUTHORIZED,
            },
            "FFP_PTNR_CHECK_DAYS": {
                description: "Refund is not allowed as original transaction made 90 days before",
                statusCode: HttpStatus.UNAUTHORIZED,
            }
        };

        return errorMap[errorName] || {
            description: null,
            statusCode: null,
        };
    }
}