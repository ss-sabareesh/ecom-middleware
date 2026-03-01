/* eslint-disable @typescript-eslint/no-unused-vars */
import { HttpException, HttpStatus, Injectable, Logger, Scope } from '@nestjs/common';
import { BcAgentService } from '../bc-agent/bc-agent.service';
import { DsdService } from '../dsd/dsd.service';
import { BcOrderStatus } from '../bc-agent/enum/bc-order-status.enum';
import { CreateOrderDto } from './dto/create-order.dto';
import { CancelOrderDto } from './dto/cancel-order.dto';
import { BcPaymentStatus } from '../bc-agent/enum/bc-payment-status.enum';
import { ConfigService } from '@nestjs/config';
import { CpgService } from '../cpg/cpg.service';
import { AttributeHelpers } from 'src/common/utils/attribute.helpers';
import { CryptoHelpers } from 'src/common/utils/crypto.helpers';
import { RefundInterface } from 'src/returns-refund/interfaces/return-refund.interface';
import { DsdRefundService } from 'src/returns-refund/refund-methods/dsd.service';
import { CpgRefundService } from 'src/returns-refund/refund-methods/cpg.service';
import { DateHelper } from 'src/common/utils/date.helpers';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateOrderFeedbackDTO } from './dto/create-order-feedback.dto';
import { AviosService } from 'src/avios/avios.service';
import { createHash } from 'crypto';
import { WebhooksService } from 'src/webhooks/webhooks.service';
import { AviosRefundService } from 'src/returns-refund/refund-methods/avios.service';
@Injectable({ scope: Scope.REQUEST })
export class OrdersService {
    private readonly environment: string;
    private readonly logger = new Logger(OrdersService.name);

    constructor(
        private readonly bcAgent: BcAgentService,
        private readonly dsd: DsdService,
        config: ConfigService,
        private readonly cpgService: CpgService,
        private readonly attributeHelper: AttributeHelpers,
        private readonly cryptoHelper: CryptoHelpers,
        private readonly dsdRefundService: DsdRefundService,
        private readonly cpgRefundService: CpgRefundService,
        private readonly aviosRefundService: AviosRefundService,
        private readonly dateHelper: DateHelper,
        private readonly prisma: PrismaService,
        private readonly aviosService: AviosService,
        private readonly webhookService: WebhooksService,
    ) {
        this.environment = config.get('NODE_ENV');
    }

    async createOrder(req: any, body: CreateOrderDto) {

        const checkoutId = body.cartId;
        let flightDetails = {}
        const paymentType = body.paymentType.toLowerCase();
        const aviosEarned = body.aviosEarned ?? 0;
        let qdfId = req?.user?.qdfId;
        const privilegeClubNumber = body?.privilegeClubNumber ?? "";
        let customerAttributes = null;
        const bcCustomerId = req.user.bcCustomerId;

        if (body.data.customerType == 'friends_family') {
            if (paymentType != "cpg") {
                return {
                    statusCode: HttpStatus.OK,
                    isError: true,
                    message: `Customer not allowed to use ${paymentType.toUpperCase()} payment method`
                }
            }
        }

        if (!/^[a-zA-Z0-9]+$/.test(String(qdfId))) {
            return {
                statusCode: HttpStatus.OK,
                isError: true,
                message: `Invalid staffId - ${qdfId}`
            }
        }

        this.logger.debug(`paymentType - ${paymentType}`);
        this.logger.debug(`checkoutId - ${checkoutId}`);

        this.logger.debug('getCheckout'); console.time('getCheckout');
        const checkoutResponse = await this.bcAgent.getCheckout(checkoutId);
        console.timeEnd('getCheckout')
        this.logger.debug(`checkoutResponse - ${checkoutResponse?.data?.id ?? "No checkout found"}`);

        if (bcCustomerId != 0) {
            this.logger.debug('getCustomer'); console.time('getCustomer');
            const customer = await this.bcAgent.getCustomer({ "id:in": bcCustomerId, "include": "attributes" });
            console.timeEnd('getCustomer');
            this.logger.debug(`getCustomer Response - ${customer?.data[0].length ? "CUSTOMER FOUND" : "CUSTOMER NOT FOUND"}`)

            this.logger.debug("transformAttrValues"); console.time('transformAttrValues');
            const attributeList = await this.bcAgent.getCustomerAttributes();
            customerAttributes = await this.attributeHelper.transformAttrValues(customer, attributeList);
            console.timeEnd('transformAttrValues');
            // this.logger.debug('transformAttrValues Response', JSON.stringify(customerAttributes))
        }

        const customerMessage: any = {
            privilegeClubNumber: customerAttributes?.MEMBER_PROFILE_ID ?? privilegeClubNumber,
            ffpNumber: customerAttributes?.FFP_NUMBER ?? "",
            aviosEarned: aviosEarned ?? Math.floor(checkoutResponse?.data?.cart?.cart_amount_inc_tax / 5),
            qPoints: body.qPoints ?? 0,
            customerType: body.data.customerType,
            isGuestCustomer: qdfId == 0 ? "yes" : "no",
            deliveryType: body.data.deliveryType.toLowerCase(),
            deliveryDetails: {
                isExpressDelivery: body?.data?.deliveryDetails?.isExpressDelivery ?? false,
                pickupType: body?.data?.deliveryDetails?.pickupType ?? "",
                pickupDate: body?.data?.deliveryDetails?.pickupDate ?? "",
                pickUpSlot: body?.data?.deliveryDetails?.pickUpSlot ?? "",
                pickUpSlotValue: body?.data?.deliveryDetails?.pickUpSlotValue ?? "",
                deliveryLocationId: body?.data?.deliveryDetails?.deliveryLocationId ?? "",
                deliveryLocation: body?.data?.deliveryDetails?.deliveryLocation ?? "",
                deliveryMethod: body?.data?.deliveryDetails?.deliveryMethod ?? '',
            },
            locale: body?.data?.locale ?? "en",
        };

        const staffNotes = {
            deliveryMethod: body?.data?.deliveryDetails?.deliveryMethod ?? '',
            wayFinder: body?.data?.deliveryDetails?.wayFinder ?? '',
            ...(body?.data?.deliveryDetails?.deliveryMethod === 'gateDelivery'
                ? {
                    gate: body?.data?.deliveryDetails?.gate ?? '',
                }
                : {
                    PUL: body?.data?.deliveryDetails?.PUL ?? '',
                }),
        };

        const staffNotesString = `{ deliveryMethod: '${body?.data?.deliveryDetails?.deliveryMethod || ''}', wayFinder: '${body?.data?.deliveryDetails?.wayFinder || ''}', ${body?.data?.deliveryDetails?.deliveryMethod === 'gateDelivery' ? `gate: '${body?.data?.deliveryDetails?.gate || ''}'` : `PUL: '${body?.data?.deliveryDetails?.PUL || ''}'`} }`;

        if (body?.data?.customerType == 'pax') {
            Object.assign(customerMessage, { customerId: qdfId });
        } else {
            Object.assign(customerMessage, { staffId: qdfId });
        }

        if (body.data.deliveryType.toLowerCase() == 'airside') {
            flightDetails = {
                "date": body?.data?.deliveryDetails?.flightDetails?.date ?? "",
                "flightNumber": body?.data?.deliveryDetails?.flightDetails?.flightNumber ?? "",
                "carrierCode": body?.data?.deliveryDetails?.flightDetails?.carrierCode ?? "",
                "destinationAirport": body?.data?.deliveryDetails?.flightDetails?.destinationAirport ?? "",
                "destination": body?.data?.deliveryDetails?.flightDetails?.destination ?? "",
                "origin": body?.data?.deliveryDetails?.flightDetails?.origin ?? ""
            }
            customerMessage.deliveryDetails.flightDetails = flightDetails
        }

        this.logger.debug(`customerMessage - ${JSON.stringify(customerMessage)}`);

        if (paymentType == "dsd" && qdfId == 0) {
            return {
                statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
                shortCode: "payment_method_not_allowed",
                message: "Guest customers are not alowed to use DSD payment method",
                isError: true,
            }
        }

        if (paymentType == "dsd") {
            this.logger.debug('dsdBalanceCheck Start');

            // If staffId from token mismatch then use STAFF_ID from customer attributes
            if (this.environment == 'production' && qdfId != customerAttributes?.STAFF_ID) {
                this.logger.debug('staffId mismatch, using STAFF_ID from customer attributes');
                qdfId = customerAttributes?.STAFF_ID;
            }

            const dsdBalanceCheck = this.environment == 'vercel-development' ? true : await this.validateDsdBalance(checkoutResponse.data.cart.cart_amount_inc_tax, qdfId);
            this.logger.debug('dsdBalanceCheck end', JSON.stringify(dsdBalanceCheck))

            if (dsdBalanceCheck) {
                this.logger.debug('createOrderWithCheckout start');
                console.time('createOrderWithCheckout');
                const result = await this.bcAgent.createOrderWithCheckout(checkoutId);
                console.timeEnd('createOrderWithCheckout');
                this.logger.debug('createOrderWithCheckout end', JSON.stringify(checkoutId))

                if (result.data.id == undefined) {
                    this.logger.debug('createOrderWithCheckout Error Response', JSON.stringify(result))
                    return {
                        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
                        isError: true,
                        data: result,
                        message: "order_failed"
                    }
                }
                this.logger.debug('createOrderWithCheckout Success Response', JSON.stringify(result?.data?.id))
                const orderId = result?.data?.id;
                this.logger.debug('getAnOrder start')
                console.time('getAnOrder');
                const orderResult = await this.bcAgent.getAnOrder(orderId);
                console.timeEnd('getAnOrder');
                this.logger.debug(`getAnOrder end ${orderResult?.id ? "ORDER FOUND: " + orderResult?.id : "ORDER NOT FOUND"}`)

                const orderInfo = {
                    "orderId": orderResult.id,
                    "amount": orderResult.total_inc_tax,
                }

                this.logger.debug('updateStaffBalance start')
                console.time('dsdBalanceUpdate function');
                const dsdBalanceUpdate: any = await this.dsd.updateStaffBalance(req.user.qdfId, orderInfo, "D");
                console.timeEnd('dsdBalanceUpdate function');
                this.logger.debug('dsdBalanceUpdate end', JSON.stringify(dsdBalanceUpdate))

                Object.assign(customerMessage, {
                    paymentStatus: (dsdBalanceUpdate?.response?.code == 1) ? BcPaymentStatus.PAID : BcPaymentStatus.DECLINED,
                    transactions: (dsdBalanceUpdate?.response?.code == 1) ? [{ mrn: dsdBalanceUpdate?.uniqueId, orderAmount: dsdBalanceUpdate?.orderAmount, transactionDate: dsdBalanceUpdate?.transactionDate, paymentMethod: paymentType.toUpperCase(), transactionStatus: BcPaymentStatus.PAID }] : [{}]
                });

                const data = {
                    ...(dsdBalanceUpdate?.response?.code == 1 && {
                        status_id: BcOrderStatus.AWAITING_FULFILLMENT
                    }),
                    payment_method: paymentType.toUpperCase(),
                    payment_provider_id: dsdBalanceUpdate?.uniqueId,
                    customer_message: JSON.stringify(customerMessage),
                    staff_notes: staffNotesString
                };

                this.logger.debug('updateOrder start', JSON.stringify(data))
                console.time('updateOrder');
                await this.bcAgent.updateOrder(orderId, data);
                console.timeEnd('updateOrder');
                this.logger.debug('updateOrder end')

                return {
                    statusCode: HttpStatus.OK,
                    message: dsdBalanceUpdate?.response?.code == 1 ? "order_created" : "The payment couldn't be processed, please try again in a few minutes",
                    isError: dsdBalanceUpdate?.response?.code !== 1,
                    ...(dsdBalanceUpdate?.response?.code !== 1 && {
                        error: { message: "The payment couldn't be processed, please try again in a few minutes" }
                    }),
                    data: {
                        ...(dsdBalanceUpdate?.response?.code == 1 && { orderId }),
                        response: dsdBalanceUpdate?.response
                    }
                }
            } else {
                return {
                    statusCode: HttpStatus.OK,
                    isError: true,
                    message: "insufficient_balance"
                }
            }
        } else if (paymentType == "paylater") {
            const result = await this.bcAgent.createOrderWithCheckout(checkoutId);
            if (result.data.id == undefined) {
                return {
                    statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
                    isError: true,
                    data: result,
                    message: "order_failed"
                }
            }

            const orderId = result?.data?.id;
            const uniqueId = `${await this.cryptoHelper.uniqueMrn(20, orderId)}`;
            await this.bcAgent.getAnOrder(orderId);

            Object.assign(customerMessage, {
                paymentStatus: BcPaymentStatus.PENDING,
            });

            const data = {
                payment_provider_id: uniqueId,
                status_id: BcOrderStatus.AWAITING_FULFILLMENT,
                payment_method: paymentType.toUpperCase(),
                customer_message: JSON.stringify(customerMessage),
                staff_notes: staffNotesString
            }

            await this.bcAgent.updateOrder(orderId, data);

            return {
                statusCode: HttpStatus.OK,
                message: "order_created",
                isError: false,
                data: {
                    orderId: orderId
                }
            }
        } else if (paymentType == "cpg") {
            this.logger.debug('createOrderWithCheckout start');
            console.time('createOrderWithCheckout');
            const result = await this.bcAgent.createOrderWithCheckout(checkoutId);
            console.timeEnd('createOrderWithCheckout');
            this.logger.debug('createOrderWithCheckout end', JSON.stringify(checkoutId))

            if (result.data.id == undefined) {
                this.logger.debug('createOrderWithCheckout error response', JSON.stringify(result))
                return {
                    statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
                    isError: true,
                    data: result,
                    message: "order_failed"
                }
            }
            this.logger.debug('createOrderWithCheckout success response', JSON.stringify(result?.data?.id))
            const orderId = result?.data?.id;
            const uniqueId = await this.cryptoHelper.uniqueMrn(20, `QD${orderId}`);

            Object.assign(customerMessage, {
                paymentStatus: BcPaymentStatus.PENDING
            });

            const data = {
                // status_id: BcOrderStatus.AWAITING_PAYMENT,
                payment_provider_id: uniqueId,
                payment_method: paymentType.toUpperCase(),
                customer_message: JSON.stringify(customerMessage),
                staff_notes: staffNotesString
            }

            await this.bcAgent.updateOrder(orderId, data);

            return await this.cpgService.getRedirectUrl(body.data.customerType, { orderId, uniqueId });
        } else if (paymentType == "avios") {
            this.logger.debug('createOrderWithCheckout start avios');
            console.time('createOrderWithCheckout');
            const result = await this.bcAgent.createOrderWithCheckout(checkoutId);
            console.timeEnd('createOrderWithCheckout');
            this.logger.debug('createOrderWithCheckout end', JSON.stringify(result));

            if (result.data.id == undefined) {
                this.logger.debug('createOrderWithCheckout start avios');
                return {
                    statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
                    isError: true,
                    data: result,
                    message: 'order_failed',
                };
            }

            const orderId = result?.data?.id;

            this.logger.debug('genereate avios handshakeRequest');
            const uniqueId = await this.cryptoHelper.uniqueMrn(15, `AV${orderId}`);
            const aviosToken = await this.aviosService.handshakeRequest(req, {
                saleCurrency: checkoutResponse?.data?.cart?.currency?.code,
                totalSaleAmount: checkoutResponse?.data?.subtotal_inc_tax,
                loggedin: false,
                bookingCabin: "ALL",
                orderId: orderId,
                partnerReferenceId: uniqueId
            })

            if (aviosToken?.isError) {
                this.logger.debug('avios_token_failed');
                return {
                    statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
                    isError: true,
                    data: aviosToken,
                    message: 'avios_token_failed',
                };
            }

            this.logger.debug('aviosToken end', JSON.stringify(aviosToken))

            const aviosPartnerReferenceId = aviosToken?.partnerReferenceId ?? "";
            const aviosRedirectUrl = aviosToken?.aviosUrl ?? "";

            const data = {
                // status_id: BcOrderStatus.AWAITING_PAYMENT,
                payment_provider_id: aviosPartnerReferenceId,
                payment_method: paymentType.toUpperCase(),
                customer_message: JSON.stringify(customerMessage),
                staff_notes: staffNotesString
            };

            await this.bcAgent.updateOrder(orderId, data);

            return {
                statusCode: HttpStatus.OK,
                message: 'redirect_url',
                isError: false,
                data: {
                    orderId: orderId,
                    redirectUrl: aviosRedirectUrl,
                },
            };

        } else {
            return {
                statusCode: HttpStatus.OK,
                isError: false,
                message: `Incorrect payment type: ${paymentType}`
            }
        }
    }

    async cancelOrder(req: any, orderId: number, body?: CancelOrderDto, returnInformation: any = null) {
        this.logger.log(`cancelOrder Start - #${orderId}`)

        const { notes: cancellationNotes, userId: adminId } = body;
        const orderResult = await this.bcAgent.getAnOrder(orderId);
        if (!orderResult?.id) {
            return { statusCode: HttpStatus.NOT_FOUND, message: "order_not_found" };
        }

        let isCancelledByRelatedStaff = false;
        let isCancelledByAdmin = false;
        let cancelledById = req?.user?.qdfId;
        let cancelledByUserName = `${req?.user?.firstName} ${req?.user?.lastName}`;
        let customerMessage = orderResult?.customer_message ? JSON.parse(orderResult.customer_message) : null;
        const aviosTransaction = customerMessage?.transactions?.find(
            (txn: { paymentMethod: string; transactionStatus: BcPaymentStatus; }) => txn.paymentMethod === "AVIOS" && txn.transactionStatus === BcPaymentStatus.PAID
        );

        if (body?.requestType === 'oms_admin') {
            isCancelledByAdmin = true;
            cancelledById = adminId
            cancelledByUserName = body?.adminName
        } else {
            if (orderResult?.customer_id !== req.user.bcCustomerId) {
                const metafields = await this.bcAgent.getAllCustomerMetafields({
                    namespace: "peoplex",
                    key: `peoplex_account_${req.user.qdfId}`,
                    include_fields: "resource_id,resource_type",
                });

                const isCustomerLinked = metafields?.data?.some(
                    item => item.resource_id === orderResult?.customer_id
                );

                if (!isCustomerLinked) {
                    return { statusCode: HttpStatus.OK, message: "customer_id_mismatch" };
                }

                isCancelledByRelatedStaff = true
            }
        }

        customerMessage = this.attributeHelper.constructOrderComments(customerMessage, "cancellationNotes", cancellationNotes)
        customerMessage = this.attributeHelper.constructOrderComments(customerMessage, "cancellationInfo", {
            cancelledBy: isCancelledByAdmin ? "customer service" : "customer",
            cancelledById,
            cancelledByUserName,
            isCancelledByRelatedStaff,
            cancelledAt: this.dateHelper.formatDate(new Date(), 'dd/MM/yyyy HH:mm:ss')
        });

        const paymentMethod = orderResult.payment_method.toLowerCase();
        const paymentStatus = customerMessage?.paymentStatus;
        let paymentResponse: any = null;
        let orderQdfCustomerId = req?.user?.qdfId ?? customerMessage?.customerId ?? customerMessage?.staffId;

        const refundInput = {
            qdfId: orderQdfCustomerId,
            cancellationNotes,
            orderInfo: {
                orderId: orderResult?.id,
                refundTotal: paymentMethod == 'avios' && aviosTransaction ? aviosTransaction?.totalBlockedCoins : orderResult.total_inc_tax,
                paymentMethod: orderResult.payment_method.toUpperCase(),
                isPartialRefund: false,
                paymentStatus,
                paymentProviderId: orderResult.payment_provider_id,
                currencyCode: orderResult.currency_code,
                orderResult
            },
            orderNotes: customerMessage,
            isCancellation: true
        } as RefundInterface

        this.logger.log(`Initiate Refund - #${orderId} - ${JSON.stringify(refundInput)}`)

        if (paymentMethod === "dsd" && orderQdfCustomerId != null) {
            paymentResponse = await this.dsdRefundService.initiate(refundInput);
        } else if (paymentMethod === "cpg") {
            paymentResponse = await this.cpgRefundService.initiate(refundInput);
        } else if (paymentMethod === "avios") {
            paymentResponse = await this.aviosRefundService.initiate(refundInput);
        } else if (paymentMethod === "avios+cpg") {
            const multiPaymentMethods = orderResult.payment_method.split("+")
            const multiPaymentProviderId = orderResult.payment_provider_id.split("+")

            // First Refund the CPG
            refundInput.orderInfo.refundTotal = aviosTransaction?.cashAmountToBePaid;
            refundInput.orderInfo.paymentMethod = multiPaymentMethods[1];
            refundInput.orderInfo.paymentProviderId = multiPaymentProviderId[1];   
            paymentResponse = await this.cpgRefundService.initiate(refundInput);
            
            this.logger.log(`CPG paymentResponse - ${JSON.stringify(paymentResponse)}`)

            // Second Refund the AVIOS
            if(!paymentResponse.isError){
                refundInput.orderInfo.refundTotal = aviosTransaction?.totalBlockedCoins;
                refundInput.orderInfo.paymentMethod = multiPaymentMethods[0];
                refundInput.orderInfo.paymentProviderId = multiPaymentProviderId[0];
                paymentResponse = await this.aviosRefundService.initiate(refundInput);

                this.logger.log(`AVIOS paymentResponse - ${JSON.stringify(paymentResponse)}`)
            }
            
        } else if (paymentMethod === "paylater") {
            paymentResponse = await this.handlePayLaterCancellation(refundInput);
        } else {
            // NO SONAR
            if (paymentMethod === "dsd" && orderQdfCustomerId == null) {
                paymentResponse = {
                    shortCode: "payment_method_not_allowed_without_staffId",
                    message: `Incorrect payment method: ${paymentMethod} without staffId`
                }
            } else {
                paymentResponse = {
                    shortCode: "payment_method_not_allowed",
                    message: `Incorrect payment method: ${paymentMethod}`
                }
            }
        }

        console.log("paymentResponse", JSON.stringify(paymentResponse))
        console.log("cancelOrder end")

        const isRefundedOrCancelled = paymentResponse?.shortCode === "refunded_successfully" || paymentResponse?.shortCode === "order_cancelled";
        const responseStatus = paymentResponse?.updateOrderResponse && isRefundedOrCancelled ? paymentResponse.updateOrderResponse.status : null;

        return {
            statusCode: paymentResponse?.statusCode ?? HttpStatus.OK,
            shortCode: paymentResponse?.shortCode ?? null,
            isError: !isRefundedOrCancelled,
            error: paymentResponse?.error,
            data: {
                mrn: paymentResponse?.data?.mrn ?? paymentResponse?.updateOrderResponse?.payment_provider_id,
                status: responseStatus
            }
        }
    }

    private async handlePayLaterCancellation(refundInput: RefundInterface) {
        const { orderInfo, orderNotes } = refundInput;
        let customerMessage = orderNotes;
        const orderBody = { status_id: BcOrderStatus.CANCELLED, customer_message: JSON.stringify(customerMessage) }
        return {
            message: "order_cancelled",
            shortCode: "order_cancelled",
            updateOrderResponse: await this.bcAgent.updateOrder(orderInfo.orderId, orderBody)
        }
    }

    // Validate DSD Balance and return boolean value true: available balance and false: insuffcient balance
    async validateDsdBalance(orderTotal: number, staffId: string): Promise<boolean> {
        this.logger.debug(`orderTotal - ${orderTotal}`, `staffId - ${staffId}`)
        console.time('getStaffBalance')
        const dsdData = await this.dsd.getStaffBalance(staffId);
        console.timeEnd('getStaffBalance')
        this.logger.debug(JSON.stringify(dsdData))
        if (dsdData?.employee_number == staffId) {
            if (dsdData?.available_amount >= orderTotal) {
                return true;
            } else {
                return false;
            }
        } else {
            if (dsdData?.Message) {
                const isInvalid = dsdData?.Message.toLowerCase().indexOf('Invalid staff id');
                if (isInvalid) {
                    throw new HttpException({ statusCode: HttpStatus.OK, message: "invalid_staff", isError: true, error: dsdData }, HttpStatus.OK)
                }
            } else {
                return false
            }
        }
    }

    async createOrderFeedback(body: CreateOrderFeedbackDTO, orderId: string) {
        try {
            console.log("============Created At: ========== ", body.createdAt,)
            console.log("========Dateeeee==================> ", new Date())
            const feedback = await this.prisma.orderFeedback.create({
                data: {
                    customerId: body.customerId,
                    rating: body.rating,
                    orderNumber: orderId,
                    datetime: body.createdAt,
                    feedback: body.feedback,
                },
            });

            return { statusCode: HttpStatus.OK, message: "Order Feedback Created Successfully", response: feedback, isError: false };
        } catch (error) {
            console.error("Error creating order feedback:", error);
            throw new HttpException({ message: 'Order Feedback Creation Failed', error }, HttpStatus.INTERNAL_SERVER_ERROR)
        }
    }

    async getDeliveredOrders() {
        try {

            console.log("Review rating webhook cron job started");
            const now = new Date();


            const twentyFourHoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
            const twentyFiveHoursAgo = new Date(now.getTime() - 25 * 60 * 60 * 1000);
            const params = {
                status_id: 10,
                min_date_modified: twentyFiveHoursAgo.toISOString(),
                max_date_modified: twentyFourHoursAgo.toISOString(),
            };

            const orders = await this.bcAgent.getOrders(params);

            if (orders.length > 0) {
                const logsData = [];
                const payloads = [];

                for (const order of orders) {
                    const payload = {
                        hash: createHash('sha256')
                            .update(Math.random().toString(36).substring(2) + Date.now())
                            .digest('hex'),
                        scope: 'store/order/review-ratings',
                        data: {
                            type: 'review-ratings',
                            id: order.id,
                        },
                    };

                    payloads.push(payload);

                    logsData.push({
                        scope: payload.scope,
                        type: payload.data.type,
                        dataId: payload.data.id,
                        isProcessed: false,
                        hashId: payload.hash,
                    });
                }

                await this.prisma.notificationLogs.createMany({
                    data: logsData,
                });

                this.processDeliveredOrdersInBackground(payloads).catch((err) => {
                    console.error('Error scheduling background jobs:', err.message);
                });
            }

            return {
                statusCode: HttpStatus.OK,
                message: 'Delivered orders logged successfully',
                isError: false,
                count: orders.length,
            };
        } catch (error) {
            console.error(
                'Error fetching orders to send mail:',
                error.response?.data || error.message,
            );
            throw new HttpException(
                {
                    message: 'Failed to fetch orders from BigCommerce',
                    error: error.response?.data || error.message,
                },
                HttpStatus.INTERNAL_SERVER_ERROR,
            );
        }
    }

    private async processDeliveredOrdersInBackground(payloads: any[]) {
        for (const payload of payloads) {

            this.webhookService.processReviewRatingWebhook(payload).catch((err) => {
                console.error('Error processing review rating webhook:', err.message);
            });
        }
    }

    async checkDuplicatedOrder(orderId: string) {
        try {
            const isDuplicated = await this.prisma.orderFeedback.findFirst({
                where: { orderNumber: orderId },
                select: { id: true },
            });

            return {
                statusCode: HttpStatus.OK,
                message: isDuplicated
                    ? 'Duplicate order found'
                    : 'No duplicate order found',
                response: { feedbackAvailable: Boolean(isDuplicated) },
                isError: false,
            };
        } catch (error) {
            console.error('Error creating order feedback:', error);
            throw new HttpException(
                { message: 'Order Feedback Creation Failed', error },
                HttpStatus.INTERNAL_SERVER_ERROR,
            );
        }
    }
}
