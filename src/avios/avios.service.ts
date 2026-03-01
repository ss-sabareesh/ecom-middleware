import { HttpException, HttpStatus, Injectable, Logger, Scope } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CashPlusAviosdto } from './dto/avios.dto';
import { AuthService } from 'src/shared/auth/auth.service';
import { HttpReqService } from 'src/http-req/http-req.service';
import { BcAgentService } from 'src/bc-agent/bc-agent.service';
import { TransactionService } from './transaction/transaction.service';
import { BcPaymentStatus } from 'src/bc-agent/enum/bc-payment-status.enum';
import { CryptoHelpers } from 'src/common/utils/crypto.helpers';
import { CpgService } from 'src/cpg/cpg.service';
import { DateHelper } from 'src/common/utils/date.helpers';
import { BcOrderStatus } from 'src/bc-agent/bc-agent.module';
import { PrismaService } from 'src/prisma/prisma.service';
import { AttributeHelpers } from 'src/common/utils/attribute.helpers';

@Injectable({ scope: Scope.REQUEST })
export class AviosService {
  private readonly logger = new Logger(AviosService.name);
  private readonly aviosSubscriptionKey: string;
  private readonly activityCode: string;
  private readonly activityDescription: string;
  private readonly classificationCode: string;
  private readonly handshakRedirectURL: string;
  private readonly partnerCode: string;

  constructor(
    private readonly httpService: HttpReqService,
    private readonly configService: ConfigService,
    private readonly authService: AuthService,
    private readonly dateHelper: DateHelper,
    private readonly bcAgent: BcAgentService,
    private readonly transactionService: TransactionService,
    private readonly cpgService: CpgService,
    private readonly cryptoHelper: CryptoHelpers,
    private readonly prisma: PrismaService,
    private readonly attributeHelper: AttributeHelpers,
  ) {
    this.aviosSubscriptionKey = this.configService.get<string>('SUBSCRIPTION_KEY_CASH_PLUS_AVIOS',);
    this.activityCode = this.configService.get<string>('ACTIVITY_CODE');
    this.activityDescription = this.configService.get<string>('ACTIVITY_DESCRIPTION');
    this.classificationCode = this.configService.get<string>('CLASSIFICATION_CODE');
    this.handshakRedirectURL = this.configService.get<string>('HANDSHAKE_REDIRECT_URL');
    this.partnerCode = this.configService.get<string>('PARTNER_CODE');
  }

  async handshakeRequest(req: any, data: CashPlusAviosdto) {
    this.logger.log('Data received for forwarding to secondary API', data);

    this.logger.log('Fetching B2B token for authorization');
    const b2bToken = await this.authService.getB2BToken();    
    const partnerReferenceId = data.partnerReferenceId;

    if (!b2bToken) {
      this.logger.log('Access denied. No authorization token found in request headers');
      throw new HttpException(
        'Access denied. No authorization token found in request headers',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const amount = data?.totalSaleAmount;
    if (amount <= 0) {
      this.logger.log('Package amount should be greater than zero');
      throw new HttpException(
        'Package amount should be greater than zero',
        HttpStatus.BAD_REQUEST,
      );
    }

    const homePageUrl = req.user.customerType == 'pax' ? this.configService.get('PAX_HOME_PAGE_URL') : this.configService.get('DUKKAN_HOME_PAGE_URL') ;    
    const callbackUrl = `${homePageUrl}api/avios/process-avios-order?orderId=${data.orderId}`;
    const encodedCallbackUrl = encodeURIComponent(callbackUrl);

    const cashPlusAviosTokenResult:any = await this.getCashPlustAviosToken(data, b2bToken, partnerReferenceId);
    const cashPlusAviosToken = cashPlusAviosTokenResult?.response?.cashPlusAviosToken
    const formattedUrl = this.handshakRedirectURL?.replace('<TOKEN_VALUE>', cashPlusAviosToken).replace('<PARTNER_REF_ID>', partnerReferenceId).replace('<REDIRECTION_URL>', `${encodedCallbackUrl}`);

    const transactionData = {
      bc_order_id: data.orderId,
      mrn_number: partnerReferenceId,
      session_id: null,
      amount: String(data.totalSaleAmount),
      payment_method: "AVIOS",
      status: "initiated",
    };

    const tokenData = {
        bc_order_id: data.orderId,
        mrn_number: partnerReferenceId,
        gatewaytoken: cashPlusAviosToken,
    };

    this.prisma.paymentTransactionRecords.create({ data: transactionData }).catch(error => console.error('Error saving Payment Transaction Record:', error));
    this.prisma.authorizationGatewayToken.create({ data: tokenData }).catch(error => console.error('Error saving Authorization Gateway Token:', error));

    return {
      isError: false,
      cashPlusAviosToken,
      partnerReferenceId,
      aviosUrl: formattedUrl,
    };
  }

  // Avios Process Order
  async processOrder(res: any, req: any, query: Record<string, any>, ) {
    // Query Output: errorCode, errorMessage, orderId, transactionId, cPId
    const { errorCode, errorMessage, orderId, transactionId } = query;    
    this.logger.log(`PROCESS AVIOS ORDER #${orderId} START`);
    console.time('AviosProcessOrder Started');
    const orderResult = await this.bcAgent.getAnOrder(orderId, {include: 'consignments.line_items'});
    const paymentProviderId: string = orderResult.payment_provider_id;
    const customerMessage = JSON.parse(orderResult.customer_message);
    const customerType = customerMessage?.customerType;
    const homePageUrl = this.configService.get(customerType === 'pax' ? 'PAX_HOME_PAGE_URL' :  'DUKKAN_HOME_PAGE_URL');
    let transactionInfo: any = null;
    let paymentStatus = null;
    const aviosTransaction = {
      aviosPartnerReferenceId: paymentProviderId,
    }
    const bcOrderId = orderResult.id    
    try {      
      this.logger.log(`Get the cashPlusAviosToken from DB #${orderResult.id}`);
      const { gatewaytoken:cashPlusAviosToken } = await this.prisma.authorizationGatewayToken.findFirst({
          where: { mrn_number: paymentProviderId, bc_order_id: Number(orderId) },
          select: { gatewaytoken: true }
      }) || {};


      if (!cashPlusAviosToken) {
        this.logger.error(`Missing cashPlusAviosToken for Order #${orderResult.id}`);
        return {
            message: `cashPlusAviosToken not found for order ID ${orderResult.id}`,
            status: "transaction_failed",
            customerType,
        }
      }

      this.logger.log(`gatewaytoken #${orderResult.id} - ${cashPlusAviosToken}`);

      // TO BE CHECKED
      if (errorCode || errorMessage) {
        this.logger.log(`GOT ERROR FROM AVIOS CALL BACK #${orderResult.id}`);
        this.logger.log(`errorCode - ${errorCode} & errorMessage - ${errorMessage}`);
        return await this.handleReleaseAvios(res, orderResult, aviosTransaction, query, customerMessage, transactionInfo, 'avios')      
      }

      this.logger.log(`Fetch Redemption details for #${orderResult.id}`);

      console.time(`Fetch Redemption details #${orderResult.id}`);
      const getRedemptionDetailsInput = {
        cashPlusAviosToken: cashPlusAviosToken,
        transactionId: transactionId,
        memberProfileId: customerMessage?.customerId,
      }
      const responseRedemption = await this.transactionService.getRedemptionDetails(getRedemptionDetailsInput, bcOrderId);
      console.timeEnd(`Fetch Redemption details #${orderResult.id}`);

      if (responseRedemption?.isError) {
        this.logger.log(`Fetch Redemption details failed for #${orderResult.id}`);
        await this.handleReleaseAvios(res, orderResult, aviosTransaction, query, customerMessage, transactionInfo, 'avios')      
        return await this.redirectToFailure(res, orderId, 'avios_fetch_failed', homePageUrl);
      }

      const responseRedemptionData = responseRedemption?.responseData;
      const paymentMethod = responseRedemptionData?.cashPaid == 0 ? 'avios' : 'avios+cpg';

      transactionInfo = {
        mrn: paymentProviderId,
        aviosTransactionId: transactionId,
        blockedCashAmountByCoins: responseRedemptionData.aviosFareLcl,
        totalBlockedCoins: responseRedemptionData.currencyValue,
        cashAmountToBePaid: responseRedemptionData.cashPaid,
        totalCashAmount: responseRedemptionData.totalSaleAmount,
        transactionStatus: BcPaymentStatus.PENDING,
        paymentMethod: 'AVIOS',
      }

      this.logger.log(`REDEEM AVIOS CURRNECY #${orderResult.id}`);
      console.time('redeemCurrency Started');
      const redeemCurrencyInput = {
        partnerReferenceId: aviosTransaction.aviosPartnerReferenceId,
        transactionId,
        memberProfileId: customerMessage?.customerId,
        orderId
      }
      const redemAvios = await this.transactionService.redeemCurrency(redeemCurrencyInput, bcOrderId);
      const redemAviosOutput = redemAvios?.responseData
      
      console.timeEnd('redeemCurrency Started');
      paymentStatus = BcPaymentStatus.PAID
      this.logger.log(`AVIOS Currency Result #${orderResult.id} - ${JSON.stringify(redemAviosOutput)}`);

      if (redemAviosOutput?.transactionInfo?.transactionId == undefined || !redemAviosOutput?.status) {
        this.logger.log(`Redeem AVIOS failed for #${orderResult.id}`);
        await this.handleReleaseAvios(res, orderResult, aviosTransaction, query, customerMessage, transactionInfo, paymentMethod)
      }

      this.logger.log(`Update Transaction Status in DB with Total blocked coins #${orderResult.id} - ${transactionInfo.totalBlockedCoins}`);
      await this.prisma.paymentTransactionRecords.update({where:{bc_order_id: orderResult.id, mrn_number: paymentProviderId}, data: {status: paymentStatus, amount: String(transactionInfo.totalBlockedCoins), session_id: transactionId} }).catch(error => console.error('Error saving Payment Transaction Record:', error));

      this.logger.log(`Add and construct the data into transactionInfo objects #${orderResult.id}`);
      transactionInfo.transactionStatus = paymentStatus;
      transactionInfo.transactionDate = this.dateHelper.formatDate(new Date(), 'dd/MM/yyyy HH:mm:ss')
      transactionInfo.redeemedTransactionId = redemAviosOutput?.transactionInfo?.transactionId;
      
      // If the whole order Paid using the AVIOS then, AVIOS earned need to 0. 
      // If there any AVIOS points then we will 0 the AVIOS earned and add the oldAviosEarned as backup value.
      if(Number(customerMessage.aviosEarned) != 0){
        this.logger.log(`Making AVIOS earned to 0 for #${orderResult.id} - OLD AVIOS EARNED: ${customerMessage.aviosEarned}`);
        customerMessage.oldAviosEarned = customerMessage.aviosEarned
        customerMessage.aviosEarned = (responseRedemptionData?.cashPaid == 0) ? 0 : Math.floor(Number(responseRedemptionData.cashPaid) / 5)
      }

      let updatedMessage = this.attributeHelper.constructOrderComments(customerMessage, "transactions", transactionInfo);
      if(responseRedemptionData?.cashPaid === 0){
        updatedMessage = this.attributeHelper.constructOrderComments(updatedMessage, "paymentStatus", paymentStatus)
      }    
      
      const uniqueId = await this.cryptoHelper.uniqueMrn(20, `QD${orderId}`);
      this.logger.log(`Generate the CPG MRN Number #${orderResult.id} - ${uniqueId}`);
      
      const data = {
        ...(responseRedemptionData?.cashPaid === 0 && { status_id: BcOrderStatus.AWAITING_FULFILLMENT }),
        ...(responseRedemptionData?.cashPaid != 0 && { payment_provider_id: `${paymentProviderId}+${uniqueId}` }),
        payment_method: paymentMethod.toUpperCase(),
        customer_message: JSON.stringify(updatedMessage),
      };

      this.logger.log(`Update to BC #${orderResult.id}`);
      await this.bcAgent.updateOrder(orderId, data);

      // If AVIOS + CASH - update the customer message and redirect the customer to CPG
      if (responseRedemptionData?.cashPaid != 0) {
        this.logger.log(`CASH COMPONENT #${orderResult.id}`);
        this.logger.log(`ORDER IS AVIOS + CPG #${orderResult.id}`);
        this.logger.log(`GET CPG REDIRECT URL #${orderResult.id}`);
        return await this.cpgService.getRedirectUrl(customerType, {
          orderId,
          uniqueId,
        });
      }

      this.logger.log(`Redirect TO #${orderResult.id} - ${homePageUrl}order-confirmation?orderId=${orderId}`);
      return res.redirect(`${homePageUrl}order-confirmation?orderId=${orderId}`);
    } catch (error) {
      this.logger.error(`Error - ${JSON.stringify(error)}`)
      return await this.redirectToFailure(
        res,
        orderId,
        paymentStatus == BcPaymentStatus.REVERSED ? 'avios_redeem_failed_but_released' : 'avios_redeem_and_release_failed',
        homePageUrl
      );
    }
    
  }

  private async handleReleaseAvios(res, orderResult, aviosTransaction, query, customerMessage, transactionInfo, paymentMethod){
    this.logger.log(`handleReleaseAvios start #${orderResult.id}`);
    const {cPId, transactionId, orderId} = query;
    let paymentStatus = null;
    const homePageUrl = this.configService.get(customerMessage?.customerType === 'pax' ? 'PAX_HOME_PAGE_URL' :  'DUKKAN_HOME_PAGE_URL');    

    this.logger.log(`releaseCurrency start #${orderResult.id}`);
    const releaseCurrencyInput = {
      partnerReferenceId: aviosTransaction?.aviosPartnerReferenceId,
      transactionId: transactionId,
      clientId: cPId,
    }

    const releaseAvios = await this.transactionService.releaseCurrency(releaseCurrencyInput, orderResult.id);
    const releaseAviosOutput = releaseAvios?.responseData;

    paymentStatus = BcPaymentStatus.REVERSED;

    if (releaseAviosOutput?.transactionInfo?.transactionId == undefined || !releaseAviosOutput?.status) {
      this.logger.log(`releaseCurrency failed #${orderResult.id}`);
      paymentStatus = BcPaymentStatus.REVERSAL_FAILED;
    }

    await this.prisma.paymentTransactionRecords.update({where:{bc_order_id: orderResult.id, mrn_number: orderResult.payment_provider_id}, data: {status: paymentStatus, amount:String(transactionInfo.totalBlockedCoins), session_id: transactionId} }).catch(error => console.error('Error saving Payment Transaction Record:', error));

      transactionInfo.transactionStatus = paymentStatus;
      transactionInfo.transactionDate = this.dateHelper.formatDate(new Date(), 'dd/MM/yyyy HH:mm:ss')
      transactionInfo.reversalTransactionId = releaseAviosOutput?.transactionInfo?.transactionId
      
      let updatedMessage = this.attributeHelper.constructOrderComments(customerMessage, "transactions", transactionInfo);
      updatedMessage = this.attributeHelper.constructOrderComments(updatedMessage, "paymentStatus", paymentStatus)

      const updateParam = {
        payment_method: paymentMethod.toUpperCase(),
        customer_message: JSON.stringify(updatedMessage),
        status_id: BcOrderStatus.INCOMPLETE,
      };

      this.logger.log(`updated BC order message and other details #${orderResult.id}`);
      await this.bcAgent.updateOrder(orderId, updateParam);

      this.logger.log(`redirectToFailure #${orderResult.id}`);
      return await this.redirectToFailure(
        res,
        orderId,
        paymentStatus == BcPaymentStatus.REVERSED ? 'avios_redeem_failed_but_released' : 'avios_redeem_and_release_failed',
        homePageUrl
      );
  }

  private redirectToFailure(res: any, orderId: string, messageCode: string, homePageUrl:string) {
    this.logger.debug(
      `Redirecting to payment failure page for orderId: ${orderId} with message: ${messageCode}`,
    );
    this.logger.debug(`REdirect TO: ${homePageUrl}payment-failure?orderId=${orderId}&message=${messageCode}`);
    this.logger.debug('res', res);
    return res.redirect(
      `${homePageUrl}payment-failure?orderId=${orderId}&message=${messageCode}`,
    );
  }

  // Private method to handle API call logic
  private async getCashPlustAviosToken(
    body: CashPlusAviosdto,
    b2bToken: string,
    partnerReferenceId: string,
  ) {
    try {
      const endpoint = `${this.configService.get<string>('CASH_PLUS_AVIOS_ENDPOINT')}/cashplusavios/get-cashplusavios-token`;


      const response = await this.httpService.post(
        endpoint,
        {
          Authorization: `Bearer ${b2bToken}`,
          'Ocp-Apim-Subscription-Key': this.aviosSubscriptionKey,
        },
        {
          ...body,
          activityCode: this.activityCode,
          activityDescription: this.activityDescription,
          classificationCode: this.classificationCode,
          partnerReferenceId: partnerReferenceId,
          partnerCode: this.partnerCode,
        },
        true,
      );

      return {
        isError: false,
        response
      };
    } catch (error) {
      const status = error.response?.status || HttpStatus.INTERNAL_SERVER_ERROR;
      const errorData =
        error.response?.data || error.message || 'Unknown error';

      throw new HttpException(
        {
          message: 'Failed to call external API',
          statusCode: status,
          error: errorData,
          isError: true,
        },
        status,
      );
    }
  }
}
interface UpdateParam {
  customer_message: string;
  status_id?: number; // Optional field
}
