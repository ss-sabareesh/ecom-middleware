import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BcAgentService } from '../bc-agent/bc-agent.service';
import { BcOrderStatus } from '../bc-agent/enum/bc-order-status.enum';
import { HttpReqService } from '../http-req/http-req.service';
import { CpgRedirectDto } from './dto/cpgRedirect.dto';
import { BcPaymentStatus } from 'src/bc-agent/enum/bc-payment-status.enum';
import { DateHelper } from 'src/common/utils/date.helpers';
import { CryptoHelpers } from 'src/common/utils/crypto.helpers';
import { AttributeHelpers } from 'src/common/utils/attribute.helpers';
import { PrismaService } from 'src/prisma/prisma.service';
import { CpgErrorCodes } from './enum/cpg-error-codes.enum';
import { TransactionService } from 'src/avios/transaction/transaction.service';
import { ProcessOrderBodyDto, ProcessOrderParamDto } from './dto/process-order.dto';

@Injectable()
export class CpgService {
    private readonly logger = new Logger(CpgService.name)
    private readonly headers: { 'Content-Type': string; };
    private readonly username:string
    private readonly password:string
    constructor(
        private readonly bcAgent: BcAgentService,
        private readonly config: ConfigService,
        private readonly httpReq:HttpReqService,
        private readonly dateHelper:DateHelper,
        private readonly cryptoHelper:CryptoHelpers,
        private readonly attributeHelper: AttributeHelpers,
        private readonly prisma: PrismaService,
        private readonly transactionService: TransactionService,
    ){
        this.headers = {
            'Content-Type': 'application/json',
        };
        this.username=this.config.get('CPG_REFUND_APPROVAL_AUTH_USERNAME');
        this.password=this.config.get('CPG_REFUND_APPROVAL_AUTH_PASSOWRD');
    }

    async getRedirectUrl(customerType:any, body: CpgRedirectDto){
        const requestInput:any = await this.getCpgInputs(body, customerType)
        return await this.handShakeRequest(requestInput);
    }

    async getCpgInputs(request: CpgRedirectDto, customerType: string){
        const { orderId, uniqueId} = request;
        const params = {
            "include": 'consignments.line_items'
        }
        const response = await this.bcAgent.getAnOrder(orderId, params);
        const customerMessageParse = JSON.parse(response.customer_message)
        //console.log(JSON.stringify(response.consignments))
        const aviosTransaction = customerMessageParse?.transactions?.find(
            (txn) => txn.paymentMethod === "AVIOS"
        );
        const promotionData = await this.bcAgent.getCartMetafield(response.cart_id, { "namespace": "promotion" });
        const promotionInfo = promotionData?.data[0] ? JSON.parse(promotionData?.data[0]?.value) : null;
        const productPromotion = promotionInfo?.productPromotions != undefined && promotionInfo?.productPromotions.length > 0 ? promotionInfo.productPromotions : null        
        //console.log(productPromotion)
        const email = response.billing_address.email;
        const phone = response.billing_address.phone;
        const grandTotal = aviosTransaction?.cashAmountToBePaid ?? response.total_inc_tax;
        const currencyCode = response.currency_code;
        const ip = response.ip_address;
        const orderSource = response.order_source;
        let phoneCountryCode = null;
        let customerNumber = null;
        let customerMessage = response.customer_message;
        const paymentProviderId = response.payment_provider_id;
        const orderResult = response;

        // Prepare products array for CPG request
        // Currently we are sending only total amount as CPG team requested because to solve the split payment issue, so now we are not sending all the products to CPG
        // This below function output will pass to the product object in response
        // const lineItems = response.consignments.flatMap((consignment: { shipping: any[]; downloads: any; }) =>
        //     // Concatenate sku values from shipping and downloads arrays
        //     consignment.shipping.concat(consignment.downloads)
        //       // Flatten the nested arrays and extract sku values
        //       .flatMap((item: { line_items: any[]; }) => item.line_items.flatMap((subItem: { product_id: any, sku: any; total_inc_tax: string; }) => {                
        //         // Check if productPromotion is not null or undefined
        //         if (!productPromotion) {
        //           return { 
        //             code: 'Customer', 
        //             amount: parseFloat(Number(subItem.total_inc_tax).toFixed(2)) || 0 
        //           };
        //         }          
        //         // Find the matching promotion based on product_id
        //         const matchingPromo = productPromotion.find((promo: { productId: any; }) => promo.productId === subItem.product_id);          
        //         // Calculate the amount, using the matching promotion if available
        //         const amount = matchingPromo 
        //           ? parseFloat(Number(matchingPromo.payableAmount).toFixed(2)) 
        //           : parseFloat(Number(subItem.total_inc_tax).toFixed(2));          
        //         // Return the object with code and amount
        //         return { 
        //           code: 'Customer', 
        //           amount: !isNaN(amount) ? amount : 0 // Ensure the amount is a valid number; fallback to 0 if NaN
        //         };
        //       }))
        //   );
          
        
        if (phone.indexOf('-') != -1) {
            const splitPhoneNumber = phone.split('-');
            phoneCountryCode = splitPhoneNumber[0];
            customerNumber = splitPhoneNumber[1]
        }else if(phone.indexOf(' ') != -1) {
            const splitPhoneNumber = phone.split(' ');
            
            // If the number contains more than 1 space, the array obj will be more than lenght 2
            // First as Country Code and remaing as phone number by (removing space) 
            if (splitPhoneNumber.length > 2) {
                phoneCountryCode = splitPhoneNumber[0];
                customerNumber = splitPhoneNumber.slice(1).join('');
            }else {
                phoneCountryCode = splitPhoneNumber[0];
                customerNumber = splitPhoneNumber[1]
            }            
        }else{
            customerNumber = phone;
        }

        //forcing to take only numerics
        customerNumber = customerNumber.replace(/\D+/g, "");

        const requestInput = {
            emailAddress: email,
            phoneNumber: phone,
            phoneCountryCode,
            customerNumber,
            totalAmount: parseFloat(grandTotal).toFixed(2),
            orderId: response.id,
            ipAddress: ip,
            orderSource: orderSource,
            products: [{code: 'Customer', amount: parseFloat(Number(grandTotal).toFixed(2)) || 0 }],
            uniqueId: uniqueId ?? paymentProviderId,
            currencyCode,
            customerMessage,
            customerType,
            orderResult,
            aviosTransaction,
            locale: customerMessageParse?.locale ?? 'en'
        }

        return requestInput;
    }

    async processOrder(request: ProcessOrderParamDto, bodyData: ProcessOrderBodyDto) {
        this.logger.debug(`CPG PROCESS ORDER SERVICE - #${request.orderId}`)
        const { orderResult, totalAmount, products } = await this.getCpgInputs({ orderId: request.orderId }, "staff");
        const { gatewayCorrelationId } = bodyData;
        let customerMessage = orderResult.customer_message;
        const paymentMethod = orderResult.payment_method.toUpperCase();
        const paymentProviderId: string = paymentMethod.toLowerCase() == "avios+cpg" ? orderResult.payment_provider_id.split("+")[1] : orderResult.payment_provider_id;
        const transactionDate = this.dateHelper.formatDate(orderResult.date_created, 'yyyy-MM-dd hh:mm:ss');        
        let paymentStatus: BcPaymentStatus | null = null;
        let bcStatus: BcOrderStatus | null = null;
        let transactionInfo: any = null;
        const customerMessageJson = JSON.parse(customerMessage)
                
        if (request.responseType.toLowerCase() === 'failed') {
            const cpgMrnInfo = await this.fetchMrnInfo(paymentProviderId);
            console.log(`cpgMrnInfo: ${JSON.stringify(cpgMrnInfo)}`)
            if (cpgMrnInfo && cpgMrnInfo?.cpgStatus?.toLowerCase() === 'set') {
                return { 
                    message: "Order updated successfully",
                    paymentStatus,
                    bcStatus: orderResult.status_id, 
                    orderId: request.orderId
                };                
            }
        }

        if(orderResult?.status_id != BcOrderStatus.INCOMPLETE && orderResult?.status_id != BcOrderStatus.AWAITING_PAYMENT){
           this.logger.error(`Order #${request.orderId} have Invalid BC status only Incompleted allowed - ${orderResult?.custom_status}`);
            return { 
                message: "Order can't be processed, the status should be incomplete",
                code: "invalidStatus",
                customerType: customerMessageJson.customerType,
                bcStatus: orderResult?.status
            };
        }

        try {
            if (request.responseType === 'success') {
                // If the responseType is success gatewayCorrelationId is must, or else redirect to the payment failure page
                if(gatewayCorrelationId == undefined || gatewayCorrelationId == null){
                    this.logger.error(`gatewayCorrelationId is missing for order #${request.orderId}`);
                    return { 
                        message: "gatewayCorrelationId is missing",
                        code: "missingGatewayCorrelationId",
                        customerType: customerMessageJson.customerType,
                        bcStatus: orderResult?.status
                    };
                }

                const { gatewaytoken } = await this.prisma.authorizationGatewayToken.findFirst({
                    where: { mrn_number: paymentProviderId, bc_order_id: orderResult.id },
                    select: { gatewaytoken: true }
                }) || {};
        
                if (!gatewaytoken) {
                    this.logger.error(`Missing gateway token for Order #${orderResult.id}`);
                    return {
                        message: `Gateway token not found for order ID ${orderResult.id}`,
                        status: "transaction_failed",
                        customerType: customerMessageJson.customerType,
                    }
                }

                let decryptedGatewayToken: string;
                try {
                    decryptedGatewayToken = await this.cryptoHelper.decrypt(gatewaytoken);
                } catch (decryptErr) {
                    this.logger.error(`Decryption failed for order ID #${orderResult.id}:`, decryptErr);

                    const { reversalResult } = await this.handleReversal(gatewayCorrelationId, totalAmount, paymentProviderId, orderResult);
                    const decrptErrorStatus = reversalResult ? BcPaymentStatus.REVERSED : BcPaymentStatus.REVERSAL_FAILED

                    this.prisma.paymentTransactionRecords.update({where:{bc_order_id: orderResult.id, mrn_number: paymentProviderId}, data: {status: `decrptErrorStatus_${decrptErrorStatus}`} }).catch(error => console.error('Error saving Payment Transaction Record:', error))

                    return {
                        message: `Failed to decrypt gateway token`,
                        code: "decryptionError",
                        status: "transaction_failed",
                        customerType: customerMessageJson.customerType,
                        bcStatus: orderResult?.status
                    };
                }
                
                const authorizationResult: any = await this.authorization(decryptedGatewayToken, paymentProviderId);
                this.logger.debug(`authorizationResult for Order #${orderResult.id}: ${JSON.stringify(authorizationResult)}`)
                if (!authorizationResult?.authStatus) {                    
                    const { reversalResult } = await this.handleReversal(gatewayCorrelationId, totalAmount, paymentProviderId, orderResult);
                    paymentStatus = reversalResult ? BcPaymentStatus.REVERSED : BcPaymentStatus.REVERSAL_FAILED;
                    (orderResult?.status_id == BcOrderStatus.AWAITING_PAYMENT) ? bcStatus = BcOrderStatus.PENDING : null
                } else {
                    paymentStatus = BcPaymentStatus.AUTHORIZED;
                    
                    this.prisma.paymentTransactionRecords.update({where:{bc_order_id: orderResult.id, mrn_number: paymentProviderId}, data: {status: paymentStatus} }).catch(error => console.error('Error saving Payment Transaction Record:', error));

                    const settlementResult: any = await this.settlement(gatewayCorrelationId, totalAmount, products, paymentProviderId);
                    this.logger.debug(`settlementResult for Order #${orderResult.id}: ${JSON.stringify(settlementResult)}`)

                    if (!settlementResult?.successful) {
                        if(settlementResult?.errors[0].errorCode != CpgErrorCodes.PAYMENT_SETTLED){
                            const { reversalResult } = await this.handleReversal(gatewayCorrelationId, totalAmount, paymentProviderId, orderResult);
                            paymentStatus = reversalResult ? BcPaymentStatus.REVERSED : BcPaymentStatus.REVERSAL_FAILED;
                            (orderResult?.status_id == BcOrderStatus.AWAITING_PAYMENT) ? bcStatus = BcOrderStatus.PENDING : null
                        }else{
                            return { 
                                message: "Payment already settled",
                                code: "unprocessibleOrder",
                                bcStatus: orderResult?.status,
                                redirect: false,
                                customerType: customerMessageJson.customerType,
                            };
                        }  
                    } else {                        
                        paymentStatus = BcPaymentStatus.PAID;
                        bcStatus = BcOrderStatus.AWAITING_FULFILLMENT;
                    }
                }
                
                this.prisma.paymentTransactionRecords
                  .update({
                    where: {
                      bc_order_id: orderResult.id,
                      mrn_number: paymentProviderId,
                    },
                    data: { status: paymentStatus },
                  })
                  .catch((error) =>
                    console.error(
                      'Error saving Payment Transaction Record:',
                      error,
                    ),
                  );

                transactionInfo = {
                    mrn: paymentProviderId,
                    orderAmount: totalAmount,
                    transactionDate: this.dateHelper.formatDate(new Date(), 'dd/MM/yyyy HH:mm:ss'),
                    transactionStatus: paymentStatus,
                    paymentMethod: "CPG"
                }
            }else if (request.responseType === 'failed') {
                paymentStatus = BcPaymentStatus.DECLINED;
            }else {
                throw new Error(`Unsupported responseType: ${request.responseType}`);
            }

            const cpgMrnInfo = await this.fetchMrnInfo(paymentProviderId);
            let transactionDetails = null;
            if (cpgMrnInfo) {
                const { correlationId, ...filteredMrnInfo } = cpgMrnInfo;
                transactionDetails = { ...transactionInfo, ...filteredMrnInfo };
            } else {
                transactionDetails = { ...transactionInfo };
            }

            customerMessage = this.updateCustomerMessage(customerMessage, transactionDetails, paymentStatus);
            this.logger.debug(`customerMessage for Order #${orderResult.id}: ${JSON.stringify(customerMessage)}`)

            const updateParam: UpdateParam = {
              customer_message: JSON.stringify(customerMessage),
                //   ...(orderResult && orderResult.payment_method.toLowerCase() === 'cpg' &&
                //     bcStatus && { status_id: bcStatus }),
                status_id: bcStatus
            };
    
            await this.bcAgent.updateOrder(request.orderId, updateParam);
    
            return { 
                message: "Order updated successfully",
                paymentStatus,
                customerType: customerMessageJson.customerType,
                bcStatus,
                orderId: orderResult.id,
                code: (request.errorMsg) ? request.errorMsg : null,
                customerMessage,
                paymentMethod
            };
        } catch (error) {
            this.logger.error(`Unhandled error processing order ID #${request.orderId}:`, error);
            // Don’t throw — just return a safe failure response
            return {
                message: "Unhandled error during order processing",
                code: "unhandledError",
                orderId: request.orderId,
                error: error.message
            };
        }
    }
    
    async handShakeRequest(data: {emailAddress: string; phoneNumber: any; totalAmount: any; products: any; orderId: number, ipAddress: string, orderSource: string, uniqueId:string, phoneCountryCode:any, customerNumber:any, currencyCode:string, customerType:string, orderResult:object, aviosTransaction:object, locale:string}){
        const {emailAddress, totalAmount, products, orderId, ipAddress, orderSource, uniqueId, phoneCountryCode, customerNumber, currencyCode, customerType, locale} = data;
        const url = `${this.config.get('CPG_ENDPOINT')}/payment/handShake`;
        // NO SONAR
        // const skuArray = products.map((sku: {code:string}) => {return sku.code});
        const appSessionId = await this.cryptoHelper.generateRandomString(40);
        const mrn = uniqueId;
        const homePageUrl = (customerType == 'staff') ? this.config.get('DUKKAN_HOME_PAGE_URL') : this.config.get('PAX_HOME_PAGE_URL')
        const body = {
            "merchantAuthentication": {
                "signature": this.config.get('CPG_SIGNATURE'),
                "merchantCode": this.config.get('CPG_MERCHANTCODE')
            },
            "mode": "R",
            "paymentRequest": {
                "appReferenceNumber": mrn,
                appSessionId,
                "userIP": ipAddress,
                "applicationLocale": locale ?? "en",
                "channelCode": "WEB",
                "deviceType": orderSource,
                "contactDetails": {
                    "emailAddress": emailAddress,
                    "phoneNumber": [
                        {
                            "country": phoneCountryCode ?? "1",
                            "phone": customerNumber ??  "1",
                        }
                    ]
                },
                "products": ["Customer"], //skuArray,
                "productList": products,
                "disableFraud": true,
                "disable3D": false,
                "currency": currencyCode,
                "totalAmount": totalAmount,
                "pointOfSale": "DOH",
                "countryOfSale": "QA",
                "briefDescription": "Qatar Duty Free",
                "description": `ECOM Order ID: ${orderId}`,
                "aptInHours": 959,
                "returnUrl": `${homePageUrl}api/payment/cpg/process-order?responseType=success&orderId=${orderId}&locale=${locale}`,
                "cancelUrl": `${homePageUrl}${locale}/checkout`,    // This the URL will placed on the back button by CPG team
                "failureUrl": `${homePageUrl}api/payment/cpg/process-order?responseType=failed&orderId=${orderId}&locale=${locale}`,
                "termsConditionsLink": `${homePageUrl}${locale}/${this.config.get('TERMS_CONDITIONS_PAGE')}`,
                "keepAliveUrl": null,
                "keepAliveInterval": 420000
            },
            "cpgParams": [
                {
                    "key": "STAFF_PAYMENT",
                    "value": customerType == 'staff' ? "Y" : "N"
                }
            ]
        };
        //console.log(JSON.stringify(body))
        try {
            this.logger.log(`Handshake URL: ${url}`)
            const response = await this.httpReq.post(url, this.headers, body)
            this.prisma.apiLog.create({
                data: {
                    entity: "CPG",
                    bc_order_id: orderId,
                    reference_id: mrn,
                    payload_name: "handshake",
                    url: url,
                    request_payload: JSON.stringify(body),
                    response_payload: response?.redirectUrl == null ? JSON.stringify(response) : null 
                }
            }).catch(error => {console.error('Error saving transaction record:', error);});

            if(response?.redirectUrl == null){
                return{
                    isError: true,
                    error: response,
                    message: response?.errors[0]?.errorMessage,
                    statusCode: HttpStatus.OK
                }
            }else{
                const transactionData = {
                    bc_order_id: orderId,
                    mrn_number: mrn,
                    session_id: appSessionId,
                    amount: totalAmount,
                    payment_method: "CPG",
                    status: "initiated",
                };
                
                const tokenData = {
                    bc_order_id: orderId,
                    mrn_number: mrn,
                    gatewaytoken: await this.cryptoHelper.encrypt(response.gatewayToken.toString(), false),
                };

                this.prisma.paymentTransactionRecords.create({ data: transactionData }).catch(error => console.error('Error saving Payment Transaction Record:', error));
                this.prisma.authorizationGatewayToken.create({ data: tokenData }).catch(error => console.error('Error saving Authorization Gateway Token:', error));

                return{
                    isError: false,
                    data: {
                        redirectUrl: response?.redirectUrl,
                        response
                    },
                    message: 'redirect_url',
                    statusCode: HttpStatus.OK
                }
            }
        } catch (error) {
            this.prisma.apiLog.create({
            data: {
                entity: "CPG",
                bc_order_id: orderId,
                reference_id: mrn,
                payload_name: "handshake",
                url: url,
                request_payload: JSON.stringify(body),
                response_payload: (typeof error === 'object' && error !== null) ? JSON.stringify(error)  : error
            }
            }).catch(error => {console.error('Error saving transaction record:', error);});            
            if(error.response != undefined){
                throw new HttpException({message: 'Handshake URL failed', error}, HttpStatus.EXPECTATION_FAILED)
            }
            console.error("handshake ERROR",JSON.stringify(error))
            throw new HttpException(error, HttpStatus.EXPECTATION_FAILED, {cause: new Error(error.data)}) 
        }
    }

    async authorization(gatewayToken: string, mrn:string){
        const url = `${this.config.get('CPG_ENDPOINT')}/payment/authorizationDetails`;
        this.logger.log(`authorization URL: ${url}`)
        const body = {
            "merchantAuthentication": {
                "signature": this.config.get('CPG_SIGNATURE'),
                "merchantCode": this.config.get('CPG_MERCHANTCODE')
            },
            gatewayToken: parseInt(gatewayToken)
        }

        let response: any;
        try {
            response = await this.httpReq.post(url, this.headers, body);

            // Log successful API call
            await this.prisma.apiLog.create({
                data: {
                    entity: "CPG",
                    reference_id: mrn,                    
                    payload_name: "authorization",
                    url: url,
                    request_payload: JSON.stringify(body),
                    response_payload: (!response?.authStatus || response.authStatus == null) ? JSON.stringify(response) : null,
                },
            });
    
            return response;
        }catch(error){
            // Log failed API call
            await this.prisma.apiLog.create({
                data: {
                    entity: "CPG",
                    reference_id: mrn,                     
                    payload_name: "authorization",
                    url: url,
                    request_payload: JSON.stringify(body),
                    response_payload: JSON.stringify(error.response?.data || error.message),
                },
            }).catch(logError => {
                console.error('Error saving API log:', logError);
            });

            if(error.response != undefined){
                throw new HttpException({message: 'Authorization URL failed', error}, HttpStatus.EXPECTATION_FAILED)
            }
            console.error(JSON.stringify(error))
            throw new HttpException(error, HttpStatus.EXPECTATION_FAILED, {cause: new Error(error.data)}) 
        }
    }

    async settlement(gatewayCorrelationId: any, totalAmount: string, products: any, mrn: string){
        const url = `${this.config.get('CPG_ENDPOINT')}/payment/settlement`;
        this.logger.log(`settlement URL #${gatewayCorrelationId}: ${url}`)
        const body = {
            "merchantAuthentication": {
                "signature": this.config.get('CPG_SIGNATURE'),
                "merchantCode": this.config.get('CPG_MERCHANTCODE')
            },
            "gatewayCorrelationId": gatewayCorrelationId,
            "settlementAmount": parseFloat(totalAmount),
            "recoString": "QDF/",
            "productList": products
        }
        try {
            const response = await this.httpReq.post(url, this.headers, body)
            
            // Log successful API call
            await this.prisma.apiLog.create({
                data: {
                    entity: "CPG",
                    reference_id: mrn,
                    payload_name: "settlement",
                    url: url,
                    request_payload: JSON.stringify(body),
                    response_payload: (!response?.successful || response.successful == null) ? JSON.stringify({response: response}) : null,
                },
            }).catch(error => console.error(`Error saving settlemt Transaction Record: #${gatewayCorrelationId}`, error, response))
    
            return response;

        }catch(error){

            await this.prisma.apiLog.create({
                data: {
                    entity: "CPG",
                    reference_id: mrn,
                    payload_name: "settlement",
                    url: url,
                    request_payload: JSON.stringify(body),
                    response_payload: JSON.stringify({message: error?.message, code: error?.code, stack: error?.stack, response: error?.response?.data || error}),
                },
            }).catch(error => console.error(`Error saving settlemt record: #${gatewayCorrelationId}`, error))
            
            
            if(error.response != undefined){
                throw new HttpException({message: `Settlement URL failed #${gatewayCorrelationId}`, error}, HttpStatus.EXPECTATION_FAILED)
            }

            this.logger.error(`Settlement URL failed #${gatewayCorrelationId}: ${JSON.stringify(error)}`);
            
            throw new HttpException(error, HttpStatus.EXPECTATION_FAILED, {cause: new Error(error.data)})             
        }
    }

    async refundInitiation(data: {mrn: string, refundAmount: number, cancellationNotes: string, currencyCode: string, orderId: number}){
        const url = `${this.config.get('CPG_ENDPOINT')}/payment/refundInitiation`;
        this.logger.log(`refundInitiation URL: ${url}`)
        const body = {
            "merchantAuthentication": {
                "signature": this.config.get('CPG_SIGNATURE'),
                "merchantCode": this.config.get('CPG_MERCHANTCODE')
            },
            "initiator": "QDF",
            "refundRequests": [
                {
                    "refundAmount": data.refundAmount,
                    "remarks": data.cancellationNotes,
                    "description": `Refund Transaction for Ecom OrderID: ${data.orderId}`,
                    "currency": data.currencyCode,
                    "mrn" : data.mrn
                }
            ]
        }

        try {
            const response = await this.httpReq.post(url, this.headers, body)
            
            // Log successful API call
            await this.prisma.apiLog.create({
                data: {
                    entity: "CPG",
                    bc_order_id: data.orderId,
                    reference_id: data.mrn,
                    payload_name: "refund_initiation",
                    url: url,
                    request_payload: JSON.stringify(body),
                    response_payload: (response.refundResponses[0] != undefined && response.refundResponses[0].errors.length > 0) ? JSON.stringify(response) : null,
                },
            });
    
            return response;

        }catch(error){
            await this.prisma.apiLog.create({
                data: {
                    entity: "CPG",
                    reference_id: data.mrn,
                    bc_order_id: data.orderId,
                    payload_name: "refund_initiation",
                    url: url,
                    request_payload: JSON.stringify(body),
                    response_payload: JSON.stringify(error.response.error)
                },
            });

            if(error.response != undefined){
                throw new HttpException({message: 'refundInitiation URL failed', error}, HttpStatus.EXPECTATION_FAILED)
            }
            console.error(JSON.stringify(error))
            throw new HttpException(error, HttpStatus.EXPECTATION_FAILED, {cause: new Error(error.data)})             
        }        
    }

    async refundApproval(data:any){
        const url = `${this.config.get('CPG_ENDPOINT')}/erp/refundAutomation`;
        this.logger.log(`refundApproval URL: ${url}`)

        const body = {
            "refundBatchId": `${Math.round(Date.now() / 1000)}_${data.orderId}`,
            "refundRequest": [
                {
                    "refundId": data.refundId,
                    "correlationId": data.correlationId,
                    "refundAmount": data.refundAmount,
                    "currency": data.currencyCode,
                    "recommendedStatus": "YES",
                    "remarks": "Refund initiated from QDFMW"
                }
            ]
        }

        Object.assign(this.headers, {auth: {username: this.username, password: this.password}});

        try {
            const basicAuth = {auth: {username: this.username, password: this.password}};
            const response = await this.httpReq.post(url, this.headers, body, undefined, basicAuth);

            // Log successful API call
            await this.prisma.apiLog.create({
                data: {
                    entity: "CPG",
                    bc_order_id: data.orderId,
                    reference_id: data.mrn,
                    payload_name: "refund_approval",
                    url: url,
                    request_payload: JSON.stringify(body),
                    response_payload: JSON.stringify(response)
                },
            });
    
            return response;

        }catch(error){            
            await this.prisma.apiLog.create({
                data: {
                    entity: "CPG",
                    bc_order_id: data.orderId,
                    reference_id: data.mrn,
                    payload_name: "refund_approval",
                    url: url,
                    request_payload: JSON.stringify(body),
                    response_payload: JSON.stringify(error.response.error)
                },
            });

            if(error.response != undefined){
                throw new HttpException({message: 'refundApproval URL failed', error}, HttpStatus.EXPECTATION_FAILED)
            }
            console.error(JSON.stringify(error))
            throw new HttpException(error, HttpStatus.EXPECTATION_FAILED, {cause: new Error(error.data)})             
        }
    }

    async reversalTransaction(gatewayCorrelationId: any, totalAmount: any, mrn:string){
        const url = `${this.config.get('CPG_ENDPOINT')}/payment/reversal`;
        this.logger.log(`reversal URL: ${url}`)
        const body = {
            "merchantAuthentication": {
                "signature": this.config.get('CPG_SIGNATURE'),
                "merchantCode": this.config.get('CPG_MERCHANTCODE')
            },
            "gatewayCorrelationId": gatewayCorrelationId,
            "reversalAmount": parseFloat(totalAmount)            
        }

        try {
            const response = await this.httpReq.post(url, this.headers, body);
            
            // Log successful API call
            await this.prisma.apiLog.create({
                data: {
                    entity: "CPG",
                    reference_id: mrn,                    
                    payload_name: "reversal",
                    url: url,
                    request_payload: JSON.stringify(body),
                    response_payload: (!response?.successful || response.successful == null) ? JSON.stringify(response) : null,
                },
            });
    
            return response;            
        }catch(error){
            if(error.response != undefined){
                throw new HttpException({message: 'reversalTransaction URL failed', error}, HttpStatus.EXPECTATION_FAILED)
            }
            console.error(JSON.stringify(error))
            throw new HttpException(error, HttpStatus.EXPECTATION_FAILED, {cause: new Error(error.data)})             
        }        
    }    

    async mrnDetails(mrn:any){
        const url = `${this.config.get('CPG_ENDPOINT')}/payment/mrnDetails`;
        const body = {
            "merchantAuthentication": {
                "signature": this.config.get('CPG_SIGNATURE'),
                "merchantCode": this.config.get('CPG_MERCHANTCODE')
            },
            "referenceNumber": mrn,
            // "fromDate": "2022-01-10T17:04:34.000+03:00 ",
            // "toDate": "2023-01-10T17:04:34.000+03:00 "
        }
        
        const response = await this.httpReq.post(url, this.headers, body)
        return (response?.responseList) ? response?.responseList : null;
    }

    // Handles reversal transactions and logs
    async handleReversal(gatewayCorrelationId: string, totalAmount: any, paymentProviderId: string, orderResult?: any) {
        try {
            const reversalResult:any = await this.reversalTransaction(gatewayCorrelationId, totalAmount, paymentProviderId);
            this.logger.debug('reversalResult for Order #${orderResult.id}', JSON.stringify(reversalResult))
            return{
                reversalResult: !reversalResult?.successful ? false : true
            }
        } catch (error) {
            console.error(`Reversal error for MRN ${paymentProviderId} and for Order #${orderResult.id}:`, error);
            throw new Error("Reversal transaction failed");
        }        
    }

    // Fetches MRN details and structures the data
    async fetchMrnInfo(paymentProviderId: string) {
        const mrnResult = await this.mrnDetails(paymentProviderId);
        // console.log('mrnResult', mrnResult)
        // Validate responseList existence and check if it's an array with at least one element
        const responseList = Array.isArray(mrnResult) && mrnResult.length > 0
            ? mrnResult
            : null;
            
        if (!responseList) {
            console.warn(`No response data found for paymentProviderId: ${paymentProviderId}`);
            return null;  // Return null if the responseList is empty or invalid
        }

        const latestTransaction = responseList.reduce((latest, current) => {
            return (current.transactionDate > latest.transactionDate) ? current : latest;
        });
        const authResponse = latestTransaction.authResponse || {};
        const paymentCredentials = authResponse.paymentCredentials || {};
    
        return {
            cardNumber: paymentCredentials.cardNumber || null,
            cardType: authResponse?.formOfPayment?.code || null,
            authCode: authResponse.authorizationCode || null,
            name: paymentCredentials.nameOnCard || null,
            cpgStatus: latestTransaction.status || null,
            correlationId: authResponse.gatewayCorrelationId || null, 
            expiry: {
                month: paymentCredentials.expMonth || null,
                year: paymentCredentials.expYear || null
            }
        };
    }
    
    // Updates customer message with transaction and payment status
    updateCustomerMessage(currentMessage: string, transactionDetails: any, paymentStatus: BcPaymentStatus) {
        let updatedMessage = this.attributeHelper.constructOrderComments(currentMessage, "transactions", transactionDetails);
        return this.attributeHelper.constructOrderComments(updatedMessage, "paymentStatus", paymentStatus);
    }
}

interface UpdateParam {
    customer_message: string;
    status_id?: number; // Optional field
}