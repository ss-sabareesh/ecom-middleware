import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BcAgentService } from '../bc-agent/bc-agent.service';
import { DateHelper } from 'src/common/utils/date.helpers';
import { HttpReqService } from '../http-req/http-req.service';
import { StaffQuotaInput, ValidateStafffQuotaDto } from './dto/staff-quota.dto';
import { CryptoHelpers } from 'src/common/utils/crypto.helpers';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class DsdService {
    private readonly dsdApi: string;
    private readonly staffQuotaApi: string;
    private readonly token: string;
    private readonly clientId: string;
    private readonly clientSecret: string;
    private readonly headers: object;
    private readonly companyName: string;
    private readonly dsdQdfElementType:string;
    private readonly environment: string;
    private readonly logger = new Logger(DsdService.name);
    private readonly qdfMwBaseUrl: string;
    constructor(
        private httpReq:HttpReqService,
        config:ConfigService,
        private bcAgent:BcAgentService,
        private dateHelper:DateHelper,
        private cryptoHelper:CryptoHelpers,
        private readonly prisma: PrismaService
        
    ){
        this.dsdApi = config.get('DSD_API');
        this.staffQuotaApi = config.get('STAFF_QUOTA_API');
        this.qdfMwBaseUrl = config.get('QDF_MW_BASE_URL');
        this.token = config.get('STAFF_QUOTA_DSD_TOKEN');
        this.clientId = config.get('STAFF_QUOTA_DSD_CLIENT_ID');
        this.clientSecret = config.get('STAFF_QUOTA_DSD_CLIENT_SECRET');
        this.companyName = config.get('STAFF_COMPANY_NAME');
        this.dsdQdfElementType = config.get('QDF_ELEMENT_TYPE');
        this.headers = {
            'Content-Type': 'application/json',
            'client_id': `${this.clientId}`,
            'client_secret': `${this.clientSecret}`,            
        };
        this.environment = config.get('NODE_ENV');
    }

    async getStaffBalance(staffId: string): Promise<GetStaffBalance>{
        const url = `${this.dsdApi}/${staffId}`;
        return await this.httpReq.get(url, this.headers);
    }

    async dispatchWebhookNotification(data:object){
        const url = `${this.qdfMwBaseUrl}/notifications`;
        console.log("dispatchWebhookNotification URL", url)
        const result = await this.httpReq.post(url, this.headers, data);
        console.log("dispatchWebhookNotification RESULT", result)
        return result;
    }

    async getDateFormat(){
        console.log(this.dateHelper.formatDate(new Date(), 'yyyy-MM-dd HH:mm:ss'));
    }

    async updateStaffBalance(staffId:any, orderResult:any, paymentType = 'D'):Promise<updateStaffBalance>{
        const originalDate = new Date();
        const url = this.dsdApi;
        const order = orderResult;
        const transactionDate = this.dateHelper.formatDate(originalDate, 'yyyy-MM-dd hh:mm:ss');
        const timeStamp =  Math.round(Date.now() / 1000);
        const uniqueID = `${order.orderId}${timeStamp}`;
        //const uniqueID = await this.cryptoHelper.uniqueMrn();
        const data = {
            'qdfInterfaceId': uniqueID.toString(),
            'empId': staffId,
            'orderId': order.orderId,
            'orderAmount': Math.round(order.amount),
            'transactionDate': transactionDate,
            'payrollElementType': paymentType,
            'qdfElementType': this.dsdQdfElementType
        }
        try {
            console.log("DSD Input", JSON.stringify(data))

            console.time('updateStaffBalance');
            const result = {
                "response": await this.httpReq.post(url, this.headers, data),
                "uniqueId": uniqueID,
                'orderAmount': Math.round(order.amount),
                'transactionDate': transactionDate
            }

            await this.prisma.apiLog.create({
                data: {
                    entity: "DSD",
                    bc_order_id: order.orderId,
                    reference_id: uniqueID,
                    payload_name: paymentType == 'D' ? "settlement" : "refund",
                    url: url,
                    request_payload: JSON.stringify(data),
                    response_payload: (result.response?.code != 1) ? JSON.stringify(result.response) : null,
                },
            });
            
            console.timeEnd('updateStaffBalance');
            
            return result;
        } catch (error) {
            console.log("DSD Error", error);
            await this.prisma.apiLog.create({
                data: {
                    entity: "DSD",
                    bc_order_id: order.orderId,                    
                    reference_id: uniqueID,
                    payload_name: paymentType == 'D' ? "settlement" : "refund",
                    url: url,
                    request_payload: JSON.stringify(data),
                    response_payload: JSON.stringify(error.response.data),
                },
            });
            throw error;
        }
    }

    async validateStaffQuotaByCart(staffId:string, body:ValidateStafffQuotaDto){        
        const {data} = await this.bcAgent.getCart(body.cartId);
        this.logger.log(`validateStaffQuota CART - ${JSON.stringify(data.id)}`);
        const staffQuotaInput:StaffQuotaInput[] = [];
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        for(const [key, value] of Object.entries(data.line_items)) {
            if(Object.values(value).length != 0){
                // eslint-disable-next-line @typescript-eslint/no-unused-vars
                for(const [item_key, item_value] of Object.entries(value)) {
                    const cartProduct = {
                        "staffId": staffId,
                        "isTravelling": body.isTravelling == true ? 1 : 0,
                        "itemId": item_value.sku,
                        "qty": item_value.quantity,
                        "totalAmount": item_value.extended_sale_price                
                    }
                    staffQuotaInput.push(cartProduct); 
                }
            }
        }

        this.logger.log('validateStaffQuota environment', this.environment);
        this.logger.log('validateStaffQuota staffQuotaInput', staffQuotaInput);

        let result = [];
        if(this.environment == 'vercel-development'){            
            let valid = false;
            staffQuotaInput.forEach((product) => {
                const cartProduct = {
                    "isValid": valid,
                    "message": "",
                    "itemId": product.itemId,
                    "qty": product.qty,
                    "totalAmount": product.totalAmount                
                }
                result.push(cartProduct); 
                valid = valid==true ? false : true
            });            
        }else{ 
            console.time('validateStaffQuota API START')
            result = await this.validateStaffQuota(staffQuotaInput)
            console.timeEnd('validateStaffQuota API END')
        }
        
        if(result == null){
            return {
                statusCode: HttpStatus.OK,
                message: "staff_quota_validation_response_empty",
                isError: true,
                data: result
            }
        }

        let isError = false;
        const errorMessage = [];
        const responseData = []
        result.forEach((cartProduct) => {
            if(cartProduct.IsValid == 0){
                isError = true;
                errorMessage.push(cartProduct?.Message);
            }

            responseData.push({
                itemId: cartProduct.ItemId,
                isBlocked: cartProduct.IsBlocked,
                isValid: cartProduct.IsValid,
                message: cartProduct.Message,
            })            
        })

        this.logger.log(`validateStaffQuota result - ${JSON.stringify(result)}`);

        return {
            statusCode: HttpStatus.OK,
            message: isError ? errorMessage.join(', ') : "staff_quota_validated",
            isError,
            data: responseData
        };
    } 

    async validateStaffQuota(data:StaffQuotaInput[]){
        const url = `${this.staffQuotaApi}`;
        console.log("validateStaffQuota URL", url)
        const result = await this.httpReq.post(url, this.headers, data);
        console.log("validateStaffQuota RESULT", result)
        return result;
    } 

    async getStaffQuota(staffId: string){
        const url = `${this.staffQuotaApi}/${this.companyName}/${staffId}`;
        console.log(`GET STAFF QUOTA URL: ${url}`)

        if(this.environment == 'vercel-development'){
            return {"error":"","status":true,"quotaList":[{"balanceAmount":7369,"categoryName":"QDF","ecoResCategoryId":5637144576,"employeeScheme":"NonTravelQuota","expirationTimeUnit":"Month","expirationTimeValue":60,"isBlocked":"No","itemId":"","purchasedAmount":1,"restrictedQtyAmount":10000,"restrictionType":"Amount","staffId":"81801","staffLimitRecId":5640447117,"totalPurchasedAmount":2631,"travelrestriction":"NonTravel"},{"balanceAmount":44569,"categoryName":"QDF","ecoResCategoryId":5637144576,"employeeScheme":"NonTravelQuota","expirationTimeUnit":"Year","expirationTimeValue":0,"isBlocked":"No","itemId":"","purchasedAmount":109,"restrictedQtyAmount":50000,"restrictionType":"Amount","staffId":"81801","staffLimitRecId":5640447149,"totalPurchasedAmount":5431,"travelrestriction":"NonTravel"},{"balanceAmount":148785.5,"categoryName":"QDF","ecoResCategoryId":5637144576,"employeeScheme":"PurchaseQuotaL1","expirationTimeUnit":"Year","expirationTimeValue":0,"isBlocked":"No","itemId":"","purchasedAmount":1214.5,"restrictedQtyAmount":150000,"restrictionType":"Amount","staffId":"81801","staffLimitRecId":5640447036,"totalPurchasedAmount":1214.5,"travelrestriction":"Both"},{"balanceAmount":0,"categoryName":"LIQUOR","ecoResCategoryId":5637144944,"employeeScheme":"NonTravelQuota","expirationTimeUnit":"","expirationTimeValue":0,"isBlocked":"Yes","itemId":"","purchasedAmount":0,"restrictedQtyAmount":0,"restrictionType":"Quantity","staffId":"81801","staffLimitRecId":5640447685,"totalPurchasedAmount":0,"travelrestriction":"NonTravel"},{"balanceAmount":0,"categoryName":"LIQUEUR CHOCOLATE","ecoResCategoryId":5637145451,"employeeScheme":"NonTravelQuota","expirationTimeUnit":"","expirationTimeValue":0,"isBlocked":"Yes","itemId":"","purchasedAmount":0,"restrictedQtyAmount":0,"restrictionType":"Quantity","staffId":"81801","staffLimitRecId":5640814110,"totalPurchasedAmount":0,"travelrestriction":"NonTravel"},{"balanceAmount":0,"categoryName":"SHOES","ecoResCategoryId":5637177581,"employeeScheme":"NonTravelQuota","expirationTimeUnit":"Month","expirationTimeValue":60,"isBlocked":"No","itemId":"","purchasedAmount":0,"restrictedQtyAmount":1,"restrictionType":"Quantity","staffId":"81801","staffLimitRecId":5640447969,"totalPurchasedAmount":0,"travelrestriction":"NonTravel"},{"balanceAmount":0,"categoryName":"SHOES","ecoResCategoryId":5637177581,"employeeScheme":"NonTravelQuota","expirationTimeUnit":"Year","expirationTimeValue":0,"isBlocked":"No","itemId":"","purchasedAmount":0,"restrictedQtyAmount":4,"restrictionType":"Quantity","staffId":"81801","staffLimitRecId":5640448001,"totalPurchasedAmount":0,"travelrestriction":"NonTravel"},{"balanceAmount":0,"categoryName":"TOBACCO MAIN","ecoResCategoryId":5637182076,"employeeScheme":"NonTravelQuota","expirationTimeUnit":"","expirationTimeValue":0,"isBlocked":"Yes","itemId":"","purchasedAmount":0,"restrictedQtyAmount":0,"restrictionType":"Quantity","staffId":"81801","staffLimitRecId":5640657256,"totalPurchasedAmount":0,"travelrestriction":"NonTravel"},{"balanceAmount":0,"categoryName":"HEATED & CIGARETTES","ecoResCategoryId":5637227082,"employeeScheme":"NonTravelQuota","expirationTimeUnit":"Month","expirationTimeValue":60,"isBlocked":"No","itemId":"","purchasedAmount":0,"restrictedQtyAmount":2,"restrictionType":"Quantity","staffId":"81801","staffLimitRecId":5640685782,"totalPurchasedAmount":0,"travelrestriction":"NonTravel"},{"balanceAmount":7369,"categoryName":"QDF","ecoResCategoryId":5637144576,"employeeScheme":"NonTravelQuota","expirationTimeUnit":"Month","expirationTimeValue":60,"isBlocked":"No","itemId":"","purchasedAmount":1,"restrictedQtyAmount":10000,"restrictionType":"Amount","staffId":"81801","staffLimitRecId":5640447117,"totalPurchasedAmount":2631,"travelrestriction":"NonTravel"},{"balanceAmount":6999,"categoryName":"Popular Category","ecoResCategoryId":5637144576,"employeeScheme":"NonTravelQuota","expirationTimeUnit":"Month","expirationTimeValue":0,"isBlocked":"No","itemId":"","purchasedAmount":109,"restrictedQtyAmount":10000,"restrictionType":"Amount","staffId":"81801","staffLimitRecId":5640447149,"totalPurchasedAmount":3001,"travelrestriction":"NonTravel"},{"balanceAmount":6999,"categoryName":"F&C","ecoResCategoryId":5637144576,"employeeScheme":"NonTravelQuota","expirationTimeUnit":"Month","expirationTimeValue":0,"isBlocked":"Yes","itemId":"","purchasedAmount":109,"restrictedQtyAmount":10000,"restrictionType":"Amount","staffId":"81801","staffLimitRecId":5640447149,"totalPurchasedAmount":3001,"travelrestriction":"NonTravel"},{"balanceAmount":6999,"categoryName":"Fragrance","ecoResCategoryId":5637144576,"employeeScheme":"NonTravelQuota","expirationTimeUnit":"Month","expirationTimeValue":0,"isBlocked":"No","itemId":"","purchasedAmount":109,"restrictedQtyAmount":10000,"restrictionType":"Amount","staffId":"81801","staffLimitRecId":5640447149,"totalPurchasedAmount":3001,"travelrestriction":"NonTravel"},{"balanceAmount":6999,"categoryName":"Makeup","ecoResCategoryId":5637144576,"employeeScheme":"NonTravelQuota","expirationTimeUnit":"Month","expirationTimeValue":0,"isBlocked":"No","itemId":"","purchasedAmount":109,"restrictedQtyAmount":5,"restrictionType":"Qunatity","staffId":"81801","staffLimitRecId":5640447149,"totalPurchasedAmount":8001,"travelrestriction":"NonTravel"},{"balanceAmount":6999,"categoryName":"bath","ecoResCategoryId":5637144576,"employeeScheme":"NonTravelQuota","expirationTimeUnit":"Month","expirationTimeValue":0,"isBlocked":"Yes","itemId":"","purchasedAmount":109,"restrictedQtyAmount":5,"restrictionType":"Qunatity","staffId":"81801","staffLimitRecId":5640447149,"totalPurchasedAmount":8001,"travelrestriction":"NonTravel"}]}
        }
        
        const timestamp = Math.round(Date.now() / 1000)
        console.time(`staffQuotas - ${timestamp}`)
        const staffQuotas = await this.httpReq.get(url, this.headers);
        console.log(`staffQuotas Error - ${JSON.stringify(staffQuotas.Error)}`)
        console.timeEnd(`staffQuotas - ${timestamp}`)


        const quotaList = []
        if (staffQuotas?.QuotaList?.length > 0) {
            staffQuotas?.QuotaList?.forEach((quota:any) => {
                const quotaArray = {
                    "balanceAmount": quota.BalanceAmount,
                    "categoryName": quota.CategoryName,
                    "ecoResCategoryId": quota.EcoResCategoryId,
                    "employeeScheme": quota.EmployeeScheme,
                    "expirationTimeUnit": quota.ExpirationTimeUnit,
                    "expirationTimeValue": quota.ExpirationTimeValue,
                    "isBlocked": quota.IsBlocked,
                    "infoCodeId": quota.InfocodeId,
                    "itemId": quota.ItemId,
                    "purchasedAmount": quota.PurchasedAmount,
                    "restrictedQtyAmount": quota.RestrictedQtyAmount,
                    "restrictionType": quota.RestrictionType,
                    "staffId": quota.StaffId,
                    "staffLimitRecId": quota.StaffLimitRecId,
                    "totalPurchasedAmount": quota.TotalPurchasedAmount,
                    "travelrestriction": quota.travelrestriction
                }
                quotaList.push(quotaArray)
            })
        }
        return {
            "error": staffQuotas.Error,
            "status": staffQuotas.Status,
            quotaList
        };
    } 

    async getStaffMonthlyQuota(staffId: string){
        const staffQuotas = await this.getStaffQuota(staffId);
        let monthlyQuota = {};
        if(staffQuotas.quotaList ==  undefined){
            return staffQuotas;
        }

        staffQuotas.quotaList.forEach((quota) => {
            if(quota.categoryName.toLowerCase() == "qdf" && quota.expirationTimeUnit.toLowerCase() == "month" && quota.employeeScheme == "NonTravelQuota"){
                monthlyQuota = {
                    total_amount: quota.restrictedQtyAmount,
                    purchased_amount: quota.totalPurchasedAmount,
                    balance_amount: quota.balanceAmount,
                }
            }
        })
        return monthlyQuota;
    }
    
    // Still fully not completed have to check where we need to use and udpate the inputs
    async updateStaffQuota(request){
        const url = this.staffQuotaApi;
        const order = await this.bcAgent.getAnOrder(request.orderId);
        const data = {
            "staffId": request.staffId,
            "orderId": request.orderId,
            "company": "qdf",
            "recId": 5640447117,
            "amount": parseFloat(order.total_inc_tax)
        }
        return this.httpReq.put(url, this.headers, data);
    }
}

export interface updateStaffBalance{
   response:{
        code: number,
        Message: string
   },
   uniqueId: string,
   orderAmount: any,
   transactionDate: string
}

export interface GetStaffBalance{
    Message?: any;
    employee_number: string,
    available_amount: number
}