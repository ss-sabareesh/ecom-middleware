/* eslint-disable @typescript-eslint/no-unused-vars */
import { HttpException, HttpStatus, Injectable, Scope } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { randomBytes } from 'crypto';
import { HttpReqService } from '../http-req/http-req.service';
import { DateHelper } from 'src/common/utils/date.helpers';
import { AttributeHelpers } from 'src/common/utils/attribute.helpers';
import { BcPaymentStatus } from './enum/bc-payment-status.enum';
import { PrismaService } from 'src/prisma/prisma.service';
import { ReturnStatus } from 'src/returns-refund/enum/return-status.enum';

@Injectable({scope: Scope.REQUEST})
export class BcAgentService {

    private readonly bcApiPath: string;
    private readonly headers: { 'Content-Type': string; 'X-Auth-Token': string; };
    private readonly clientId: string;
    private readonly clientSecret: string;
    private readonly storeUrl: string;
    private readonly storeHash: string;
    private readonly environment:string;
    private readonly testingStaffId:string;

    constructor(
        private readonly httpReq: HttpReqService,
        config: ConfigService,
        private readonly jwt: JwtService,
        private readonly dateHelper: DateHelper,
        private readonly attributeHelper: AttributeHelpers,
        private readonly prisma: PrismaService,
    ) {
        this.bcApiPath = config.get('BC_API_PATH');
        this.clientId = config.get('BC_CLIENT_ID');
        this.clientSecret = config.get('BC_CLIENT_SECRET');
        this.storeUrl = config.get('BC_STORE_URL');
        this.storeHash = config.get('BC_STORE_HASH');
        this.environment = config.get('NODE_ENV');
        this.testingStaffId = config.get('TESTING_STAFF_ID');
        this.headers = {
            'Content-Type': 'application/json',
            'X-Auth-Token': `${config.get('BC_ACCESS_TOKEN')}`,
        };
    }

    //Store
    getChannelSiteDetails(channel_id: number): Promise<any> {
        const url = `${this.bcApiPath}/v3/channels/${channel_id}/site`;
        return this.httpReq.get(url, this.headers, null, true);
    }

    //Store
    getStoreDetails(): Promise<any> {
        const url = `${this.bcApiPath}/v2/store`;
        return this.httpReq.get(url, this.headers, null, true);
    }

    //Customer
    getCustomer(params?: object): Promise<any> {
        const url = `${this.bcApiPath}/v3/customers`;
        return this.httpReq.get(url, this.headers, params, true);
    }

    createCustomer(body: object): Promise<any> {
        const url = `${this.bcApiPath}/v3/customers`;
        return this.httpReq.post(url, this.headers, body, true);
    }

    updateCustomer(body?: object): Promise<any> {
        const url = `${this.bcApiPath}/v3/customers`;
        return this.httpReq.put(url, this.headers, body, true);
    }

    //Customer Attribute
    getCustomerAttributes(params?: object): Promise<any> {
        const url = `${this.bcApiPath}/v3/customers/attributes`;
        return this.httpReq.get(url, this.headers, params, true);
    }

    updateCustomerAttribute(body?: object): Promise<any> {
        const url = `${this.bcApiPath}/v3/customers/attribute-values`;
        return this.httpReq.put(url, this.headers, body, true);
    }

    getAllCustomerGroup(params?: object): Promise<any> {
        const url = `${this.bcApiPath}/v2/customer_groups`;
        return this.httpReq.get(url, this.headers, params, true);
    }

    getCustomerGroup(customerGroupId:number, params?: object): Promise<any> {
        const url = `${this.bcApiPath}/v2/customer_groups/${customerGroupId}`;
        return this.httpReq.get(url, this.headers, params, true);
    }

    createCustomerGroup(body: object): Promise<any> {
        const url = `${this.bcApiPath}/v2/customer_groups`;
        return this.httpReq.post(url, this.headers, body, true);
    }

    getAllCustomerMetafields(params: object): Promise<any> {
        const url = `${this.bcApiPath}/v3/customers/metafields`;
        return this.httpReq.get(url, this.headers, params, true);    }

    //Catalog
    getAllProducts(body?: object): Promise<any> {
        const url = `${this.bcApiPath}/v3/catalog/products`;
        return this.httpReq.get(url, this.headers, body, true);
    }

    getAProduct(productId: number, params?: object): Promise<any> {
        const url = `${this.bcApiPath}/v3/catalog/products/${productId}`;
        return this.httpReq.get(url, this.headers, params, true);
    }

    getProductMetafields(productId: number, params?: object): Promise<any> {
        const url = `${this.bcApiPath}/v3/catalog/products/${productId}/metafields`;
        return this.httpReq.get(url, this.headers, params, true);
    }

    getAProductMetafields(productId: number, metafieldId: number, params?: object): Promise<any> {
        const url = `${this.bcApiPath}/v3/catalog/products/${productId}/metafields/${metafieldId}`;
        return this.httpReq.get(url, this.headers, params, true);
    }

    createProductMetafields(productId: number, body?: object): Promise<any> {
        const url = `${this.bcApiPath}/v3/catalog/products/${productId}/metafields`;
        return this.httpReq.post(url, this.headers, body, true);
    }

    updateProductMetafields(productId: number, metafieldId: number, body?: object): Promise<any> {
        const url = `${this.bcApiPath}/v3/catalog/products/${productId}/metafields/${metafieldId}`;
        return this.httpReq.put(url, this.headers, body, true);
    }

    getABrand(brandId: number, params?: object): Promise<any> {
        const url = `${this.bcApiPath}/v3/catalog/brands/${brandId}`;
        return this.httpReq.get(url, this.headers, params, true);
    }

    getAllBrands(params?: object): Promise<any> {
        const url = `${this.bcApiPath}/v3/catalog/brands/`;
        return this.httpReq.get(url, this.headers, params, true);
    }


    //Orders
    getOrders(params?: object): Promise<any> {
        const url = `${this.bcApiPath}/v2/orders`;
        return this.httpReq.get(url, this.headers, params, true);
    }

    getAnOrder(orderId: number, params?: object): Promise<any> {
        const url = `${this.bcApiPath}/v2/orders/${orderId}`;
        return this.httpReq.get(url, this.headers, params, true);
    }

    updateOrder(orderId: number, body?: object): Promise<any> {
        const url = `${this.bcApiPath}/v2/orders/${orderId}`;
        return this.httpReq.put(url, this.headers, body, true);
    }

    getListOrderProducts(orderId: number, params?: object): Promise<any> {
        const url = `${this.bcApiPath}/v2/orders/${orderId}/products`;
        return this.httpReq.get(url, this.headers, params, true);
    }

    async createOrderWithCheckout(id: string, body?: object): Promise<any> {
        const url = `${this.bcApiPath}/v3/checkouts/${id}/orders`;
        return await this.httpReq.post(url, this.headers, body, true);
    }

    //getCheckout
    getCheckout(id: string, params?: object): Promise<any> {
        const url = `${this.bcApiPath}/v3/checkouts/${id}`;
        return this.httpReq.get(url, this.headers, params, true);
    }

    //getCart
    getCart(id: string, params?: object): Promise<any> {
        const url = `${this.bcApiPath}/v3/carts/${id}`;
        return this.httpReq.get(url, this.headers, params, true);
    }

    getCartMetafield(id: string, params?: object): Promise<any> {
        const url = `${this.bcApiPath}/v3/carts/${id}/metafields`;
        return this.httpReq.get(url, this.headers, params, true);
    }

    //orderTransaction
    refundQuota(orderId: number, body?: object): Promise<any> {
        const url = `${this.bcApiPath}/v3/orders/${orderId}/payment_actions/refund_quotes`;
        return this.httpReq.post(url, this.headers, body, true);
    }

    createRefund(orderId: number, body?: object): Promise<any> {
        const url = `${this.bcApiPath}/v3/orders/${orderId}/payment_actions/refunds`;
        return this.httpReq.post(url, this.headers, body, true);
    }

    async generateJwtToken(bcCustomerId: number): Promise<string> {
        const dateCreated = Math.round((new Date()).getTime() / 1000);

        const payload = {
            'iss': this.clientId,
            'iat': dateCreated,
            'jti': randomBytes(16).toString('hex'),
            'operation': 'customer_login',
            'store_hash': this.storeHash,
            'customer_id': bcCustomerId,
            'redirect_to': `${this.storeUrl}`
        };

        return `${this.storeUrl}/login/token/${await this.jwt.signAsync(payload, { secret: this.clientSecret, algorithm: 'HS256' })}`;
    }

    async getTransformedOrder(orderId: number) {
        const order = await this.getAnOrder(orderId);
        const orderProducts = await this.getListOrderProducts(orderId);
        const cartMetaData = await this.getCartMetafield(order.cart_id, { "namespace": "promotion" });
        const transformedProducts = this.transformProducts(orderProducts, cartMetaData);
        const customerId = order.customer_id;
        let customer = null;
        let transformAttrValue = <any>[];
        let staffId = null;
        const bcCustomerMessage = order?.customer_message ? JSON.parse(order.customer_message) : {}        
        let CancellationDetails = {}

        try {        
            if(customerId != 0){
                customer = await this.getCustomer({ "id:in": customerId, "include": "attributes" });
                if (customer?.data?.[0]?.attributes?.length) {
                    const customerAttributes = await this.getCustomerAttributes();
                    transformAttrValue = await this.attributeHelper.transformAttrValues(customer, customerAttributes);
                }else{
                    console.warn(`Customer data is empty or invalid for customerId: ${customerId}`);
                }
            }

            const customerCompany = customer?.data?.[0]?.company ?? null;
            if(transformAttrValue.STAFF_ID != undefined || transformAttrValue.STAFF_ID != null){
                const hasAlphabets = /[a-zA-Z]/.test(transformAttrValue.STAFF_ID);
                if(hasAlphabets && this.environment !== 'production'){
                    staffId = `Qatar Airways/${this.testingStaffId}`
                }else{
                    staffId = (transformAttrValue.STAFF_ID != null) ? `${customerCompany}/${transformAttrValue.STAFF_ID}` : `${customerCompany}/${bcCustomerMessage?.staffId}`
                }
            }else if(bcCustomerMessage?.staffId){
                staffId = `${customerCompany}/${bcCustomerMessage?.staffId}`
            }
            
            const transformedPaymentList = this.transformPaymentList(order, staffId);
            const transformedReturnList = await this.transformReturnList({orderId, paymentStatus: bcCustomerMessage.paymentStatus, billingAddress: order.billing_address, transformedProducts});

            const FlightInformation = {
                "FlightNumber": bcCustomerMessage?.deliveryDetails?.flightDetails?.flightNumber ?? null,
                "Destination": bcCustomerMessage?.deliveryDetails?.flightDetails?.destination ?? null,
                "Origin": bcCustomerMessage?.deliveryDetails?.flightDetails?.origin ?? null,
                "FlightDateTime": bcCustomerMessage?.deliveryDetails?.flightDetails?.date ?? null,
                "FlightCarrierCode": bcCustomerMessage?.deliveryDetails?.flightDetails?.carrierCode ?? null,
            }

            //Formatting Date
            const pickupDate = bcCustomerMessage?.deliveryDetails?.pickupDate ?? null;
            const customerType = bcCustomerMessage?.customerType ?? transformAttrValue.CUSTOMER_TYPE;

            // Adding cancellationInfo
            if((bcCustomerMessage?.cancellationInfo != null || bcCustomerMessage?.cancellationInfo != undefined)){
                let cancelledBy: string | null = null;
                if (bcCustomerMessage?.cancellationInfo?.cancelledBy == null) {
                    cancelledBy = null;
                } else if (bcCustomerMessage.cancellationInfo.cancelledBy.toLowerCase() !== "Customer Service") {
                    cancelledBy = "Customer";
                } else {                    
                    cancelledBy = "Customer Service";
                }
                CancellationDetails = {
                    "CancelledBy": cancelledBy, 
                    "CancelledUserID": bcCustomerMessage?.cancellationInfo?.cancelledById ?? null,
                    "CancelledUserName": bcCustomerMessage?.cancellationInfo?.customerName ?? null,
                    "CancelledDatetime": bcCustomerMessage?.cancellationInfo?.cancelledAt ?? null,
                    "cancelledNotes": bcCustomerMessage?.cancellationNotes ?? null
                }
            }

            let deliveryOption = null;
            if(bcCustomerMessage?.deliveryDetails?.pickupType == 'office'){
                deliveryOption = 'Pickup Point';
            }else if(bcCustomerMessage?.deliveryDetails?.pickupType == 'arrival'){
                deliveryOption = 'Pickup Point'
            }else if(bcCustomerMessage?.deliveryDetails?.pickupType == 'departure'){
                deliveryOption = bcCustomerMessage?.deliveryDetails?.deliveryMethod == "gateDelivery" ? 'Gate Delivery' : 'Pickup Point'
            }            

            let collectionPoint = null;
            const parseStaffNotes = this.staffNoteParser(order.staff_notes);
            console.log("staffNotes", parseStaffNotes)
            if(bcCustomerMessage?.deliveryDetails?.deliveryMethod == "gateDelivery"){
                collectionPoint = parseStaffNotes?.Gate ?? null;
            }else if(bcCustomerMessage?.deliveryDetails?.pickupType == 'pickupPoint'){
               collectionPoint = parseStaffNotes?.PUL ?? null;
            }

            return {
                "ECOMOrderId": order.id.toString(),
                "ECOMOrderStatus": order.status,
                "ECOMCustId": order.customer_id.toString(),
                "ECOMCustName": (customerId !== 0 && customer?.data?.[0])  ? `${customer.data[0].first_name ?? ''} ${customer.data[0].last_name ?? ''}`.trim() : `${order.billing_address.first_name ?? ''} ${order.billing_address.last_name ?? ''}`.trim(),
                "ECOMFFPNumber": (transformAttrValue.FFP_NUMBER === undefined) ? null : transformAttrValue.FFP_NUMBER,
                "StaffId": customerType == "friends_family" ? `/${transformAttrValue.RELATED_STAFF_ID}` : staffId,
                "Department": (transformAttrValue.DEPARTMENT === undefined) ? null : transformAttrValue.DEPARTMENT,
                "ECOMRemarks": order.staff_notes ?? null,
                "ECOMOrderCreatedDate": this.dateHelper.formatDate(order.date_created, 'dd/MM/yyyy HH:mm:ss'),
                "ECOMDeliveryDateTime": pickupDate,
                "EcomOrderCurrency": order.currency_code,
                "AviosPointsEarned": bcCustomerMessage?.aviosEarned ,
                "ECOMOrderType": customerType == "friends_family" ? "family" : customerType,
                "ECOMLocationId": (bcCustomerMessage?.deliveryDetails?.deliveryLocationId) ? parseInt(bcCustomerMessage?.deliveryDetails?.deliveryLocationId) : null,
                "ECOMPickUpType": bcCustomerMessage?.deliveryDetails?.pickupType ?? null,
                "ECOMDeliveryLocation": bcCustomerMessage?.deliveryDetails?.deliveryLocation ?? null,
                "IsExpressOrder": bcCustomerMessage?.deliveryDetails?.isExpressDelivery ? "Yes" : "No",
                "DeliveryOption" : deliveryOption,
                "CollectionPoint": collectionPoint,
                FlightInformation,
                "NoOfItemLines": transformedProducts.length,
                "PaymentType": order.payment_method,
                "NoOfPaymentLines": transformedPaymentList.length,
                "TotalTaxAmount": parseFloat(order.total_tax),
                "TotalNetAmount": parseFloat(order.total_inc_tax),
                "TotalOrderAmount": parseFloat(order.subtotal_inc_tax),
                "LinesList": transformedProducts,
                "CancelledDetails": CancellationDetails,
                "ReturnList": transformedReturnList,
                "PaymentList": transformedPaymentList,
                "meta": {
                    "FlexField1": null,
                    "FlexField2": null,
                    "FlexField3": null,
                    "FlexField4": null,
                }
            }
        } catch (error) {
            throw new HttpException(error, HttpStatus.EXPECTATION_FAILED)
        }
    }
    
    async transformReturnList(orderInfo: { orderId: number; paymentStatus: string; billingAddress:any, transformedProducts:any}) {
        const {orderId, paymentStatus, billingAddress, transformedProducts} = orderInfo;

        if (![BcPaymentStatus.PARTIALLY_REFUNDED, BcPaymentStatus.REFUNDED].map(String).includes(paymentStatus)) {
            return [];
        }     

        const returnWithDetails = await this.prisma.returns.findMany({
            where: {order_id: orderId, return_status_id: ReturnStatus.REFUNDED},
            orderBy: { id: 'desc' },
            include: {
                return_status: true,
                return_items: true,
            },
        });

        if(!returnWithDetails.length){
            return [];
        } 

        let returnList = [];
        for (const returnOrder of returnWithDetails) {
            let returnLineList = []
            let lineNo = 1;
            let createdByEmail = null;
            let qcByEmail = null;
            for (const returnOrderItem of returnOrder.return_items) {
                const matchedItem = transformedProducts.find((item: { ItemId: string; }) => item.ItemId === returnOrderItem.product_sku);
                //console.log(matchedItem)
                const item = {                    
                    ItemLineNo: lineNo++,
                    ItemId: returnOrderItem.product_sku,
                    ReturnQty: returnOrderItem.return_quantity,
                    ReturnLinePrice:  parseFloat(Number(returnOrderItem.unit_price).toFixed(2)),
                    ReturnTotalPrice: parseFloat(Number(returnOrderItem.refund_amount).toFixed(2)),
                    DiscAmount: matchedItem.DiscAmount,
                    DiscPct: matchedItem.DiscPct,
                    ECOMPromoCode: matchedItem.ECOMPromoCode,
                    GroupID: null,
                    PromotionApplied: matchedItem.PromotionApplied,
                    TaxAmount: matchedItem.TaxAmount,
                    ReturnReason: returnOrderItem.return_reason
                }
                returnLineList.push(item)
            }

            if (returnOrder.user_type == 'CS') {
                const user = await this.prisma.bcUsers.findUnique({
                where: {
                    user_id: parseInt(returnOrder.created_by),
                },
                });

                createdByEmail = user?.email ?? null;
            } else if (returnOrder.user_type == 'customer') {
                if (returnOrder.customer_id.toString() == returnOrder.created_by) {
                    createdByEmail = billingAddress.email;
                }
            }

            if(returnOrder.qc_by != null){
                const qcUser = await this.prisma.bcUsers.findUnique({
                where: {
                    user_id: parseInt(returnOrder.qc_by),
                },
                });

                qcByEmail = qcUser?.email ?? null;
            }

            const returnData = {
                RetunrId: returnOrder.id,
                ReturnCreatedAt: this.dateHelper.formatDate(returnOrder.created_at, 'dd/MM/yyyy HH:mm:ss'),                
                ReturnCreatedBy: createdByEmail,                
                ReturnApproveAt: this.dateHelper.formatDate(returnOrder.qc_datetime, 'dd/MM/yyyy HH:mm:ss'),                
                ReturnApproveBy: qcByEmail,
                ReturnAmount: parseFloat(Number(returnOrder.refund_amount).toFixed(2)),
                NoOfLines: returnOrder.return_items.length,
                LinesList: returnLineList
            }

            returnList.push(returnData)
        }
        return returnList
    }

    transformProducts(orderProducts: any[], promotionData: any) {
        const products = []
        let lineNo = 1;
        // console.log(`promotionData - ${JSON.stringify(promotionData)}`)
        const promotionInfo = promotionData?.data[0] ? JSON.parse(promotionData?.data[0]?.value) : null;
        const productPromotion = promotionInfo?.productPromotions != undefined && promotionInfo?.productPromotions.length > 0 ? promotionInfo.productPromotions : null        
        orderProducts.forEach((product) => {
            let externalPromotionId = null;
            let salesPrice = null;
            let salesTotalLinePrice = null;
            let promotionType = null;
            let promotionValue = null;
            let payableAmount = null

            if(productPromotion != null){
                productPromotion.forEach((promotion) => {
                    if(product.product_id == promotion.productId){
                        externalPromotionId = promotion.externalId;
                        promotionType = (promotion?.promotionReward?.reward_type !== undefined) ? promotion?.promotionReward?.reward_type : null;
                        promotionValue = (promotion?.promotionReward?.reward_value !== undefined) ? promotion?.promotionReward?.reward_value : null;
                        salesPrice = promotion.fullPriceBeforeDiscount
                        salesTotalLinePrice = promotion.price
                        payableAmount = promotion.payableAmount
                    }
                })
            }

            const item = {
                "ItemLineNo": lineNo++,
                "ItemId": product.sku,
                "SalesQty": product.quantity,
                "SalesPrice" : salesPrice != null ? parseFloat(Number(salesPrice).toFixed(2)) : parseFloat(Number(product.price_inc_tax).toFixed(2)),
                "TotalLinePrice" : salesTotalLinePrice != null ? parseFloat(Number(salesTotalLinePrice).toFixed(2)) : parseFloat(Number(product.total_inc_tax).toFixed(2)),
                "DiscAmount" : promotionType == 'value' ? promotionValue : null,
                "DiscPct" : promotionType == 'percentage' ? promotionValue : null,
                "ECOMPromoCode" : externalPromotionId,
                "GroupID" : null,
                "PromotionApplied": externalPromotionId != null ? "yes" : "no",
                "TotalLineAmount" : payableAmount != null ? parseFloat(Number(payableAmount).toFixed(2)) : parseFloat(Number(product.total_inc_tax).toFixed(2)),
                "TaxAmount" : parseFloat(Number(product.total_tax).toFixed(2)),
                "ItemFlexField1": null,
                "ItemFlexField2": null
            }

            products.push(item)
        })
        return products;
    }

    transformPaymentList(order: any, staffId: any) {
        let bcCustomerMessage = order?.customer_message ? JSON.parse(order.customer_message) : {}
        let transactions = bcCustomerMessage?.transactions;

        // Normalize transactions if it's not already an array
        if (transactions && !Array.isArray(transactions)) {
            bcCustomerMessage = this.attributeHelper.constructOrderComments(bcCustomerMessage);
            transactions = bcCustomerMessage?.transactions ?? [];
        }

        if (!Array.isArray(transactions) || transactions.length === 0) return [];

        let lineNo = 1;

        return transactions.reduce((methods: any[], transaction: any) => {
            const paymentMethod = transaction?.paymentMethod;
            if (!paymentMethod || !this.isValidTransaction(transaction)) return methods;

            const methodKey = paymentMethod.toLowerCase();
            const paymentInfo = this.buildPaymentInfo(transaction, staffId, lineNo++, methodKey, order.currency_code);
            methods.push(paymentInfo);

            return methods;
        }, []); // Safe: start with empty array        
    }

    private isValidTransaction(transaction: any): boolean {
        return transaction.transactionStatus === BcPaymentStatus.PAID || transaction.transactionStatus === BcPaymentStatus.REFUNDED;
    }

    private buildPaymentInfo(transaction: any, staffId: any, lineNo: number, methodKey: string, currencyCode:string): any {
        let paymentAmount: number | null = null;
        let paymentCardNumber: string | null = null;
        let paymentCardType: string | null = null;
        let paymentStatus: string | null = null;
        let paymentAuthCode: string | null = null;

        const orderAmount = transaction.orderAmount;
        const refundAmount = transaction.refundAmount;

        if (methodKey === "cpg") {
            paymentAmount = orderAmount ? parseFloat(orderAmount) : parseFloat(refundAmount);
            paymentCardNumber = transaction.cardNumber ?? null;
            paymentCardType = transaction.cardType ?? null;
            paymentStatus = transaction.transactionStatus;
            paymentAuthCode = transaction.authCode ?? null;
        } else if (methodKey === "dsd") {
            const amount = orderAmount ?? refundAmount;
            paymentAmount = parseFloat(Number(Math.round(amount)).toFixed(2));
            paymentCardNumber = staffId;
            paymentCardType = transaction.paymentMethod.toUpperCase();
            paymentStatus = transaction.transactionStatus ?? transaction.type;
        } else if (methodKey === "avios") {
            paymentAmount = parseFloat(Number(transaction.blockedCashAmountByCoins).toFixed(2));
            paymentStatus = transaction.transactionStatus ?? transaction.type;         
        }

        return {
            PaymentLineNo: lineNo,
            PaymentMode: methodKey === "cpg" ? "CC" : transaction.paymentMethod.toUpperCase(),
            PaymentDescription: null,
            PaymentAmount: paymentAmount,
            PaymentCardNumber: paymentCardNumber,
            PaymentRefNumber: transaction.mrn ?? transaction.id,
            PaymentCardType: paymentCardType,
            PaymentStatus: paymentStatus === "debit" ? "paid" : paymentStatus,
            PaymentAuthCode: paymentAuthCode,
            CpgPaymentStatus: transaction.cpgStatus ?? null,
            PayerName: transaction.name ?? null,
            ReturnId: transaction.returnId ?? null,
            PaymentCurrency: methodKey === "avios" ? methodKey.toUpperCase() : currencyCode, 
            AviosPoints: transaction.totalBlockedCoins ?? null,
            PaymentFlexField1: null,
            PaymentFlexField2: null,
            PaymentFlexField3: null,
            PaymentFlexField4: null,
        };
    }

    private staffNoteParser(input: string): Record<string, any> {
    try {
        // Case 1: If input looks like JSON (starts with { and ends with })
        if (input.trim().startsWith("{") && input.trim().endsWith("}")) {
            const normalized = input.replace(/'/g, '"');
            return JSON.parse(normalized);
        }

        // Case 2: Delimited key:value pairs (like Gate:E2,PUL:NN,...)
        const obj: Record<string, any> = {};
        input.split(",").forEach(part => {
        const [key, value] = part.split(":");
        if (key && value !== undefined) {
            obj[key.trim()] = value.trim();
        }
        });
        return obj;
    } catch (err) {
        console.error("Failed to parse:", err);
        return {};
    }
    }
    
    getProductImages(productId: string, params?: object): Promise<any> {
        const url = `${this.bcApiPath}/v3/catalog/products/${productId}/images`;
        return this.httpReq.get(url, this.headers, params, true);
    }
   
    getAllCurrencies(params?: object): Promise<any> {
        const url = `${this.bcApiPath}/v2/currencies`;
        return this.httpReq.get(url, this.headers, params, true);
    }
}