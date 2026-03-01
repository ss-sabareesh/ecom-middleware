import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthService } from 'src/shared/auth/auth.service';
import { HttpReqService } from 'src/http-req/http-req.service';
import { BcAgentService } from 'src/bc-agent/bc-agent.service';
import { BcPaymentStatus } from '../../bc-agent/enum/bc-payment-status.enum';
import { DateHelper } from 'src/common/utils/date.helpers';
import { PrismaService } from 'src/prisma/prisma.service';
import { AttributeHelpers } from 'src/common/utils/attribute.helpers';
import { GetRedemptionDetailsDto, RedeemCurrencyDto, RefundCurrencyDto, ReleaseCurrencyDto } from './dto/avios-transaction.dto';
// import { RefundInterface } from 'src/returns-refund/interfaces/return-refund.interface';
// import { AviosRefundService } from 'src/returns-refund/refund-methods/avios.service';

@Injectable()
export class TransactionService {
  private readonly logger = new Logger(TransactionService.name);
  private readonly debitSubscriptionKey: string;
  private readonly cashPlusAviosSubscriptionKey: string;

  constructor(
    private readonly httpService: HttpReqService,
    private readonly configService: ConfigService,
    private readonly authService: AuthService,
    private readonly bcAgent: BcAgentService,
    private readonly dateHelper: DateHelper,
    private readonly prisma: PrismaService,
    private readonly attributeHelper: AttributeHelpers,
    private readonly aviosRefundService: AviosRefundService,
  ) {
    this.debitSubscriptionKey = this.configService.get<string>(
      'SUBSCRIPTION_KEY_DEBIT',
    );
    this.cashPlusAviosSubscriptionKey = this.configService.get<string>(
      'SUBSCRIPTION_KEY_CASH_PLUS_AVIOS',
    );
  }
  
  async getRedemptionDetails(body: GetRedemptionDetailsDto, bcOrderId:number): Promise<any> {    
    const token = await this.authService.getB2BToken();
    const accessToken = `Bearer ${token}`;
    if(!token) return null;
    const url = `${this.configService.get<string>('CASH_PLUS_AVIOS_ENDPOINT')}/cashplusavios/get-redemption-details`;    
    return await this._callApi(url, accessToken, {body, bcOrderId}, "get-redemption-details");
  }

  async redeemCurrency(body: RedeemCurrencyDto, bcOrderId:number): Promise<any> {
    const token = await this.authService.getB2BToken();
    const accessToken = `Bearer ${token}`;
    if(!token) return null;
    const url = `${this.configService.get<string>('CASH_PLUS_AVIOS_ENDPOINT')}/debit/redeem-currency`;
    return await this._callApi(url, accessToken, {body, bcOrderId}, "redeem-currency");
  }

  async releaseCurrency(body: ReleaseCurrencyDto, bcOrderId:number): Promise<any> {
    const token = await this.authService.getB2BToken();
    const accessToken = `Bearer ${token}`;
    if(!token) return null;
    const url = `${this.configService.get<string>('CASH_PLUS_AVIOS_ENDPOINT')}/debit/release-currency`;
    return await this._callApi(url, accessToken, {body, bcOrderId}, "release-currency");
  }

  async refundCurrency(body: RefundCurrencyDto, bcOrderId:number): Promise<any> {
    const token = await this.authService.getB2BToken();
    const accessToken = `Bearer ${token}`;
    const url = `${this.configService.get<string>('CASH_PLUS_AVIOS_ENDPOINT')}/debit/refund-currency`;
    return await this._callApi(url, accessToken, {body, bcOrderId}, "refund-currency");
  }

  private async _callApi(url: string, authorization: string, data: any, payloadName?: string) {
    
    const { body, bcOrderId } = data;
    this.logger.log(`_callApi for ${payloadName} - #${bcOrderId}`);
    this.logger.log(`${payloadName} - ${url} - #${bcOrderId}`);

    try {
      const headers = {
        'Content-Type': 'application/json',
        Authorization: authorization,
        'Ocp-Apim-Subscription-Key': payloadName == 'get-redemption-details' ? this.cashPlusAviosSubscriptionKey : this.debitSubscriptionKey,
      };
      
      const responseData = await this.httpService.post(url, headers, body, true);

      this.logger.log(`responseData - ${payloadName} - ${JSON.stringify(responseData)}`);

      await this.prisma.apiLog.create({
          data: {
            entity: "AVIOS",
            reference_id: body.partnerReferenceId,
            bc_order_id: bcOrderId,
            payload_name: payloadName,
            url: url,
            request_payload: JSON.stringify(body),
            response_payload: (!responseData?.status || responseData.transactionInfo?.transactionId == undefined) ? JSON.stringify(responseData) : null,
          },
      });

      if (responseData?.errorObject?.length > 0) {
        const firstError = responseData.errorObject[0];
        const statusCode = this.mapErrorNameToStatusCode(firstError.errorName);
        return {
          isError: true,
          statusCode,
          responseData
        };       
      }

      return {
        isError: false,
        responseData
      };
    } catch (error) {
      const status = error.response?.status || HttpStatus.BAD_REQUEST;
      const errorData = error.response?.data || error.message || 'Unknown error';

      this.logger.error(
        `Error calling external API: ${url}\nStatus: ${status}\nError: ${JSON.stringify(errorData)}`,
      );

      await this.prisma.apiLog.create({
        data: {
          entity: "AVIOS",
          reference_id: body.partnerReferenceId,
          bc_order_id: bcOrderId,
          payload_name: payloadName,
          url: url,
          request_payload: JSON.stringify(body),
          response_payload: JSON.stringify({message: error?.message, code: error?.code, stack: error?.stack, response: error?.response?.data || error}),
        },
      }).catch(error => console.error(`Error saving AVIOS ${payloadName} record: #${body.partnerReferenceId}`, error))     
       
      return {
        isError: true,
        message: 'Transaction API failed',
        ...errorData,
      };
    }
  }

  // async handleAviosRefund(
  //   orderId: any,
  // ) {
  //   const params = {
  //     include: 'consignments.line_items',
  //   };
  //   const orderResult = await this.bcAgent.getAnOrder(orderId, params);
  //   const customerMessage = JSON.parse(orderResult.customer_message)
  //   const homePageUrl = customerMessage?.customerType == 'pax' ? this.configService.get('PAX_HOME_PAGE_URL') : this.configService.get('DUKKAN_HOME_PAGE_URL');
  //   const paymentProviderId: string = orderResult.payment_method.toLowerCase() == "avios+cpg" ? orderResult.payment_provider_id.split("+")[0] : orderResult.payment_provider_id;
  //   let orderQdfCustomerId = customerMessage?.customerId ?? customerMessage?.staffId;
  //   const aviosTransaction = customerMessage?.transactions?.find(
  //     (txn) => txn.paymentMethod === "AVIOS" && txn.paymentMethod === BcPaymentStatus.PAID
  //   );

  //   try {      
  //     const refundInput = {
  //         qdfId: orderQdfCustomerId,
  //         cancellationNotes: null,
  //         orderInfo: {
  //             orderId: orderResult?.id,
  //             refundTotal: aviosTransaction?.totalBlockedCoins,
  //             paymentMethod: orderResult.payment_method.toUpperCase(),
  //             isPartialRefund: false,
  //             paymentStatus: customerMessage?.paymentStatus,
  //             paymentProviderId: paymentProviderId,
  //             currencyCode: orderResult.currency_code,
  //             orderResult
  //         },
  //         orderNotes: customerMessage,
  //         isCancellation: false,
  //         isFailureRefund: true
  //     } as RefundInterface

  //     const paymentResponse = await this.aviosRefundService.initiate(refundInput);
      
  //     return {
  //       shortCode: paymentResponse?.shortCode === "refunded_successfully" ? 'cpg_failed_avios_refunded' : 'cpg_failed_avios_refund_failed',
  //       isError: true,
  //       error: paymentResponse?.error
  //     }
  //   } catch (err) {
  //     throw new HttpException({message: 'some thing went wrong', err}, err?.status || HttpStatus.UNPROCESSABLE_ENTITY)
  //   }
  // }

  private mapErrorNameToStatusCode(errorName: string): number {
    const errorMap: Record<string, number> = {
      UVS_524: HttpStatus.UNAUTHORIZED,
      AUTH_TOKEN_MISSING: HttpStatus.UNAUTHORIZED,
      REDEMPTION_TRANSACTION_ID_IS_MANDATORY: HttpStatus.BAD_REQUEST,
      SECURE_TOKEN_MDT: HttpStatus.BAD_REQUEST,
      FFP_FFP_CID_MDT: HttpStatus.BAD_REQUEST,
      FFP_GEN_CPID_INVL: HttpStatus.BAD_REQUEST,
      UVS_521: HttpStatus.UNAUTHORIZED,
    };

    return errorMap[errorName] || HttpStatus.BAD_REQUEST;
  }
}

interface UpdateParam {
  customer_message: string;
  status_id?: number; // Optional field
}
