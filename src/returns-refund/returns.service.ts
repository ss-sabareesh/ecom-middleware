import {
  HttpException,
  HttpStatus,
  Injectable
} from '@nestjs/common';
import { BcAgentService } from 'src/bc-agent/bc-agent.service';
import { PrismaService } from 'src/prisma/prisma.service';
import { ReturnStatus } from './enum/return-status.enum';
import {
  CreateReturnPrismaDto,
  RejectReturnDto,
} from './dto/returns.dto';
import { Prisma } from '@prisma/client';
import { DateHelper } from 'src/common/utils/date.helpers';

@Injectable()
export class ReturnsService {
  constructor(
    private bcAgent: BcAgentService,
    private prisma: PrismaService,
    private dateHelperService: DateHelper
  ) {}

  /*
    - Retrieves return data using the provided OrderID.
    - Merges return items into a single dataset based on productId, including both created and non-created products.
    - Aggregates data from three sources: BC Order Data, Promotion Data, and Return Data.
  */
  async getReturnOrderData(bcOrderId: number | null = null,returnId: number = null,) {
    try {
      let orderId = bcOrderId;
      let usertype = null;
      let createdById = null;
      let createdByName = null;
      let createdByEmail = null;
      let qcById = null;
      let qcByName = null;
      let qcByEmail = null;

      // Fetch Return Data (All returns or specific return based on returnId)
      const returnWhereClause = {};
      if (returnId) {
        // return_unique_id
        returnWhereClause['id'] = returnId;
      }
      if (orderId) {
        returnWhereClause['order_id'] = orderId;
   
      }

      if(orderId !=null && returnId == null){
        returnWhereClause['return_status_id'] = {
          not: ReturnStatus.RETURN_REJECTED,
        };
      }

      const returnWithDetails = await this.prisma.returns.findMany({
        where: returnWhereClause,
        include: {
          return_status: true, // Fetch status label
          return_items: true, // Fetch return items
        },
      });

      // console.log(returnWithDetails)

      if ((isNaN(orderId) || orderId == null) && returnWithDetails.length > 0) {
        orderId = returnWithDetails?.[0]?.order_id;
      }
      
      if ((!isNaN(returnId) || returnId != null) && returnWithDetails.length > 0) {
        usertype = returnWithDetails?.[0]?.user_type;
        createdById = returnWithDetails?.[0]?.created_by;
        qcById = returnWithDetails?.[0]?.qc_by;
      }

      // Fetch Order Data with line items
      const bcOrderData = await this.bcAgent.getAnOrder(orderId, {
        include: 'consignments.line_items',
      });

      // Fetch Promotion Data
      const promotionData = await this.bcAgent.getCartMetafield(
        bcOrderData.cart_id,
        { namespace: 'promotion' },
      );

      const promotionInfo = promotionData?.data?.[0]
        ? JSON.parse(promotionData.data[0].value)
        : null;

      const productPromotions =
        promotionInfo?.productPromotions?.length > 0
          ? promotionInfo.productPromotions
          : [];

      const items = this.extractAllLineItems(bcOrderData);

      // Process & Transform Data
      const itemsList = this.transformDataItemData(
        productPromotions,
        returnWithDetails,
        items,
        !!returnId, // Pass a flag indicating if we need to filter items based on returnId
      );

      // console.log("returnWithDetails:", JSON.stringify(returnWithDetails));
      // console.log("productPromotions:", JSON.stringify(productPromotions));
      // console.log("items:", JSON.stringify(items));

      // Calculate total refund amount
      const totalRefundAmount = returnWithDetails.reduce((sum, returnOrder) => {
        // Convert returnOrder.refund_amount to a number if it's a Decimal
        const refundAmount =
          parseFloat(returnOrder.refund_amount.toString()) || 0;
        return sum + refundAmount;
      }, 0);

      if (usertype == 'CS') {
        const user = await this.prisma.bcUsers.findUnique({
          where: {
            user_id: parseInt(createdById),
          },
        });

        createdByEmail = user?.email ?? null;
        createdByName = user?.user_name ?? null;
      } else if (usertype == 'customer') {
        if (bcOrderData.customer_id == createdById) {
          createdByEmail = bcOrderData.billing_address.email;
          createdByName = `${bcOrderData.billing_address.first_name} ${bcOrderData.billing_address.last_name}`;
        }
      }

      if(qcById != null){
        const qcUser = await this.prisma.bcUsers.findUnique({
          where: {
            user_id: parseInt(qcById),
          },
        });

        qcByEmail = qcUser?.email ?? null;
        qcByName = qcUser?.user_name ?? null;
      }

      return {
        statusCode: HttpStatus.OK,
        shortCode: 'order_return_data',
        isError: false,
        data: {
          bcOrderId: bcOrderData.id,
          returnId: returnId ? returnId : null,
          returnStatusId: returnWithDetails?.[0]?.return_status?.return_status_id,
          returnStatus: returnWithDetails?.[0]?.return_status?.label,
          bcOrderStatusId: bcOrderData.status_id,
          bcOrderStatus: bcOrderData.status,
          bcOrderCustomStatus: bcOrderData.custom_status,
          subtotal: parseFloat(Number(bcOrderData.subtotal_inc_tax).toFixed(2)),
          total: parseFloat(Number(bcOrderData.total_inc_tax).toFixed(2)),
          totalOrderQuantity: bcOrderData.items_total,
          paymentMethod: bcOrderData.payment_method,
          orderMrn: bcOrderData.payment_provider_id,
          mrn: bcOrderData.payment_provider_id,
          refundMrn: returnWithDetails?.[0]?.refund_mrn,
          currency: bcOrderData.currency_code,
          customerMessage: bcOrderData.customer_message,
          totalRefundAmount: parseFloat(Number(totalRefundAmount).toFixed(2)),
          createdAt: this.dateHelperService.convertUTCToQatarTime(returnWithDetails?.[0]?.return_status?.created_at),
          createByInfo: {
            usertype,
            createdById,
            createdByEmail,
            createdByName,
          },
          qcInfo:{
            qcById,
            qcByName,
            qcByEmail,
            qcMessage: returnWithDetails?.[0]?.staff_notes ?? null,
            qcAt: returnWithDetails?.[0]?.qc_datetime ? this.dateHelperService.convertUTCToQatarTime(returnWithDetails?.[0]?.qc_datetime) : null

          },
          customerInfo: {
            customerId: bcOrderData.customer_id,
            firstName: bcOrderData.billing_address.first_name,
            lastName: bcOrderData.billing_address.last_name,
            customerEmail: bcOrderData.billing_address.email,
            customerPhone: bcOrderData.billing_address.phone,
          },
          shippingInfo: {},
          itemsList,
        },
      };
    } catch (error) {
      console.error('Error in getReturnOrderData:', error);
      throw new HttpException(error.response, error.statusCode);
    }
  }

  transformDataItemData(
    productPromotions: any[] = [],
    returns: any[] = [],
    lineItems: any[],
    filterByReturnId: boolean,
  ): any[] {
    try {
      const promoMap = new Map(
        (productPromotions || []).map((promo) => [promo?.productId, promo]),
      );

      const returnAggregatedMap = new Map();

      for (const returnOrder of returns || []) {
        for (const returnItem of returnOrder?.return_items || []) {
          if (!returnItem?.bc_product_id) continue;

          const productId = returnItem.bc_product_id;
          const returnItemId = returnItem.return_item_id;
          const sku = returnItem.product_sku;
          if (!returnAggregatedMap.has(sku)) {
            returnAggregatedMap.set(sku, {
              refundAmount: 0,
              returnedQuantity: 0,
              returnReason: returnItem.return_reason,
            });
          }

          const aggregated = returnAggregatedMap.get(sku);
          aggregated.refundAmount += returnItem.refund_amount
            ? parseFloat(Number(returnItem.refund_amount).toFixed(2))
            : 0;
          aggregated.returnedQuantity += returnItem.return_quantity
            ? Number(returnItem.return_quantity)
            : 0;

          returnAggregatedMap.set(sku, aggregated);
        }
      }

      // console.log(returnAggregatedMap);

      let transformedItems = lineItems.map((item) => {
        const promo = promoMap.get(item.product_id);
        const returnData = returnAggregatedMap.get(item.sku) || {
          refundAmount: 0,
          returnedQuantity: 0,
          returnReason: null,
        };
        const totalAmount =
          promo?.payableAmount != null
            ? parseFloat(Number(promo.payableAmount).toFixed(2))
            : parseFloat(Number(item.total_inc_tax).toFixed(2));

        return {
          productId: item.product_id,
          orderItemId: item.id,
          orderId: item.order_id,
          name: item.name,
          sku: item.sku,
          // returnItemId: returnData.return_item_id ?? null,
          orderQuantity: item.quantity,
          unitPrice: promo?.fullPriceBeforeDiscount
            ? parseFloat(Number(promo.fullPriceBeforeDiscount).toFixed(2))
            : parseFloat(Number(item.price_inc_tax).toFixed(2)),
          totalAmount,
          discountedAmount: promo?.discountedSum
            ? parseFloat(Number(promo.discountedSum).toFixed(2))
            : 0,
          isPromoApplied: !!promo,
          isReturnable:
            returnData.returnedQuantity === item.quantity ? false : true,
          refundAmount: returnData.refundAmount,
          returnedQuantity: returnData.returnedQuantity,
          remainingQuantity: item.quantity - returnData.returnedQuantity,
          discountedUnitPrice: totalAmount / item.quantity,
          returnReason: returnData.returnReason,
        };
      });

      // If we are fetching by returnId, filter only items that are in the return
      if (filterByReturnId) {
        const returnProductIds = new Set(
          returns.flatMap((ret) =>
            ret.return_items.map(
              (ri: { product_sku: any }) => ri.product_sku,
            ),
          ),
        );

        transformedItems = transformedItems.filter((item) =>
          returnProductIds.has(item.sku),
        );
      }

      return transformedItems;
    } catch (error) {
      console.error('Error in transformDataItemData:', error);
      return [];
    }
  }

  extractAllLineItems(order: any): any[] {
    if (!order || typeof order !== 'object') return [];

    // Extract from shipping consignments (physical products)
    const shippingItems =
      order.consignments?.flatMap((consignment: { shipping: any[] }) =>
        consignment.shipping?.flatMap((shipping) => shipping.line_items ?? []),
      ) ?? [];

    // Extract from downloads (digital products)
    const downloadItems =
      order.consignments?.flatMap((consignment: { downloads: any[] }) =>
        consignment.downloads?.flatMap(
          (downloads) => downloads.line_items ?? [],
        ),
      ) ?? [];

    // Extract from email (gift certificates, etc.)
    const emailItems = [];

    // Combine all line items
    return [...shippingItems, ...downloadItems, ...emailItems];
  }

  async getAllReturns(page: number, pageLimit: number, orderId: string) {
    const returnWhereClause = {};
    if (orderId) {
      returnWhereClause['order_id'] = parseInt(orderId);
    }
    const totalCount = await this.prisma.returns.count();
    const returnWithDetails = await this.prisma.returns.findMany({
      where: returnWhereClause,
      orderBy: { id: 'desc' },
      include: {
        return_status: true,
        return_items: true,
      },
      ...(pageLimit ? { take: pageLimit, skip: (page - 1) * pageLimit } : {}), // Apply pagination only if pageLimit exists
    });

    let transformedReturnData = [];

    const totalRefundAmount = Math.round(returnWithDetails.reduce((sum, returnOrder) => {
      let refundAmount = 0;
      if(returnOrder.return_status_id != ReturnStatus.RETURN_REJECTED){
        refundAmount = parseFloat(returnOrder.refund_amount.toString()) || 0;
      }
      return sum + refundAmount;
    }, 0) * 100) / 100;
    
    for (const item of returnWithDetails) {
      const qcById = item?.qc_by;
      let qcByEmail = null;
      let qcByName = null;

      if(qcById != null){
        const qcUser = await this.prisma.bcUsers.findUnique({
          where: {
            user_id: parseInt(qcById),
          },
        });
      
        qcByEmail = qcUser?.email ?? null;
        qcByName = qcUser?.user_name ?? null;
      }

      transformedReturnData.push({
        returnId: item.id,
        orderId: item.order_id,
        customerEmail: item.customer_email,
        customerId: item.id,
        returnStatusId: item.return_status_id,
        returnStatus: item.return_status.label,
        orderMrn: item.order_mrn,
        refundMrn: item.refund_mrn,
        refundAmount: item.refund_amount,
        paymentMethod: item.payment_method,
        currency: item.currency_code,
        isOrderReturnable: totalRefundAmount == item.order_total_amount.toNumber() ? false : true,
        createdAt: this.dateHelperService.convertUTCToQatarTime(item.created_at),
        qcInfo:{
          qcById,
          qcByName,
          qcByEmail,
          qcMessage: item?.staff_notes,
          qcAt: item?.qc_datetime ? this.dateHelperService.convertUTCToQatarTime(item?.qc_datetime) : null
        },
      });
    }

    return {
      statusCode: HttpStatus.ACCEPTED,
      data: {
        totalCount,
        data: transformedReturnData,
      },
    };
  }

  async createReturn(data: any) {
    const { orderId, userId, createdBy, items } = data;
    let newReturnId = 'R1';
    
    // Create return status before creating the return
    await this.addReturnStatusData()
    
    const lastReturn = await this.prisma.returns.findFirst({
      orderBy: { id: 'desc' },
    });

    if (lastReturn) {
      const lastNumber = lastReturn.id;
      newReturnId = `R${lastNumber + 1}`;
    }

    // Fetch the order return data
    const orderReturnInfo = await this.getReturnOrderData(orderId);
    const orderData = orderReturnInfo?.data;
    const customerMessage = orderData?.customerMessage ? JSON.parse(orderData.customerMessage) : null;
    const qdfCustomerId =  customerMessage?.staffId ? customerMessage.staffId : customerMessage.ffpNumber; 

    // Validate the return items
    const {
      isError,
      error,
    }: { isError: Boolean; error: validateReturnItems[] } =
      this.validateReturnItems(orderReturnInfo, items);
    if (isError) {
      return {
        isError,
        error,
        data: null,
        statusCode: HttpStatus.OK,
      };
    }

    const itemQuantityMap = new Map(
      items.map((item: { returnReason: any; sku: any; quantity: any }) => 
        [item.sku, { quantity: item.quantity, returnReason: item.returnReason }]
      )
    );
    
    // console.log("itemQuantityMap", itemQuantityMap);
    
    // Map order data to return items
    const returnItems = orderData?.itemsList.map((orderItem) => {

        // Get return data from map
        const returnData = itemQuantityMap.get(orderItem.sku) as {quantity: number; returnReason?: string};
    
        // If productId doesn't exist in the map, skip processing
        if (!returnData) return null;
    
        const returnQuantity = returnData.quantity;
        const returnReason = returnData.returnReason;
    
        // Calculate the discounted unit price and refund amount
        const discountedUnitPrice = orderItem.totalAmount / orderItem.orderQuantity;
        const refundAmount = discountedUnitPrice * returnQuantity;
    
        return {
          bc_product_id: orderItem.productId,
          bc_order_item_id: orderItem.orderItemId,
          bc_order_id: orderItem.orderId,
          product_name: orderItem.name,
          product_sku: orderItem.sku,
          ordered_quantity: orderItem.orderQuantity,
          return_quantity: returnQuantity,
          unit_price: orderItem.unitPrice,
          discounted_unit_price: discountedUnitPrice,
          item_total_amount: orderItem.totalAmount,
          refund_amount: refundAmount,
          return_reason: returnReason || "", // Use return reason if available
        };
      }).filter(Boolean); // Filter out null values

    // Calculate the total refund amount
    const totalRefundAmount = returnItems.reduce((sum, returnOrder) => {
    const returnRefundAmount = parseFloat(returnOrder.refund_amount.toString()) || 0; return sum + returnRefundAmount;}, 0);

    // Create the return information DTO
    const returnInfo: CreateReturnPrismaDto = {
      return_id: newReturnId, // Ensure this is generated correctly, perhaps using a UUID or other unique approach
      order_id: orderData?.bcOrderId,
      customer_email: orderData?.customerInfo?.customerEmail,
      customer_id: orderData?.customerInfo?.customerId,
      qdf_customer_id: qdfCustomerId,
      return_status_id: ReturnStatus.RETURN_CREATED,
      order_total_amount: orderData?.total,
      refund_amount: totalRefundAmount,
      payment_method: orderData.paymentMethod,
      order_mrn: orderData.mrn,
      user_type: createdBy,
      created_by: userId.toString(),
      currency_code: orderData.currency,
      return_items: {
        create: returnItems, // Creating the return items in the same query
      },
    };

    // console.log("createReturnInfo",JSON.stringify(returnInfo));

    try {
      // Perform the Prisma query to create the return record with items
      const createdReturn = await this.prisma.returns.create({
        data: returnInfo,
        include: {
          return_items: true,
        },
      });

      return {
        isError: false,
        data: createdReturn,
        statusCode: HttpStatus.CREATED,
      };
    } catch (error) {
      console.error('Database Error: ', error);
      if (error.code === 'P2002') {
        // Unique constraint violation
        return {
          isError: true,
          error: {
            message: 'A return with this ID already exists. Please try again.',
          },
          data: null,
          statusCode: HttpStatus.CONFLICT,
        };
      }
      throw new HttpException({error}, error.statusCode);
    }
  }

  validateReturnItems(orderData: any, items: any,): { isError: boolean; error: validateReturnItems[] } {
    // item: The items received to the API to create return
    // orderData/returnItem: the variable have the whole order data includes return data so that we can easily validate it.

    let itemErrors: validateReturnItems[] = [];
    
    // console.log(orderData)
    // console.log(items)`

    for (const item of items) {
      const returnItem = orderData.data.itemsList.find(
        (returnItem: { sku: any }) =>
          returnItem.sku === item.sku,
      );

      // Rule 1: Check if the productId is in the return items list
      if (!returnItem) {
        itemErrors.push({
          sku: item.sku,
          error: 'product_not_found:SKU',
        });
      }else if(item.quantity > (returnItem ? returnItem?.remainingQuantity : 0)){
        // Rule 2: Check if the input quantity exceeds the remaining quantity
        itemErrors.push({
          sku: item.sku,
          error: 'quantity_mismatch',
          allowedQuantity: returnItem?.remainingQuantity,
          quantityReceived: item.quantity,
        });
      }
    }

    return {
      isError: itemErrors.length > 0 ? true : false,
      error: itemErrors.length > 0 ? itemErrors : null,
    };
  }

  async addReturnStatusData(){
    const returnStatuses = [
      { label: "Return Created" },
      { label: "Return Accepted" },
      { label: "Return Rejected" },
      { label: "Refund Initiated" },
      { label: "Refund Failed" },
      { label: "Refunded" }
    ];
    const totalCount = await this.prisma.returnStatus.count();

    if(totalCount == 0){
      await this.prisma.returnStatus.createMany({
        data: returnStatuses
      });
      return true
    }else{
      return false
    }
  }

  async getAllStatus(){
    return await this.prisma.returnStatus.findMany();
  }

  async updateStatus(returnId: number, body?: RejectReturnDto){
    try{
      console.log(body.statusId)
      let updateData = {};
      updateData['return_status_id'] = body.statusId;
      
      if(body?.qcBy){
        updateData['qc_by'] = body.qcBy;
        updateData['qc_datetime'] = new Date()
      }
      
      if(body?.notes){
        updateData['staff_notes'] = body.notes;
      }
      
      const retursStatusUpdate = await this.prisma.returns.update({
        where:{order_id: body.orderId, id: returnId},
        data: updateData,
      });

      return {
        isError: false,
        statusCode: HttpStatus.OK,
        shorCode: "status_updated",
        error:{},
        data: retursStatusUpdate
      }
    }catch(error){
      console.log('statusUpdate Error', error)
      if(error instanceof Prisma.PrismaClientKnownRequestError){
        console.log("error.code", error.code)
        if (error.code === 'P2025') {
          throw new HttpException({
            isError: true,
            shortCode: "record_not_found",
            message: "Record not Found, check return Id and order Id",
            data: {},
            error:{
              message: "Record not Found, check return Id and order Id"
            }
          }, HttpStatus.UNPROCESSABLE_ENTITY);
        }
      }      
      throw new HttpException({isError: true, statusCode: HttpStatus.UNPROCESSABLE_ENTITY, error:{message: "Some thing went wrong"}}, HttpStatus.UNPROCESSABLE_ENTITY)
    }
  }
}

interface validateReturnItems {
  sku?: number;
  error: string;
  allowedQuantity?: number;
  quantityReceived?: number;
}