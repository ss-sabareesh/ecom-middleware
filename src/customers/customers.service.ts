import { Injectable, Logger, Scope } from '@nestjs/common';
import { BcAgentService } from 'src/bc-agent/bc-agent.service';
import { AttributeHelpers } from 'src/common/utils/attribute.helpers';
import { DateHelper } from 'src/common/utils/date.helpers';
import { PrismaService } from 'src/prisma/prisma.service';
import { CustomerUpsertInfo } from './interfaces/customer.interface';

@Injectable({scope: Scope.REQUEST})
export class CustomersService {
    private readonly logger = new Logger(CustomersService.name)
    constructor(
        private readonly prisma: PrismaService,
        private readonly bcAgent: BcAgentService,
        private readonly dateHelper: DateHelper,
        private readonly attributeHelper:AttributeHelpers,        
    ) {}
    
    /***************** UPSERT CUSTOMER DATA *****************/
    async customerUpsert(customerData: CustomerUpsertInfo){
        const {
            firstName,
            lastName,
            middleName,
            email,
            memberProfileId,
            ffpNumber,
            title,
            countryCode,
            mobileNumber,
            dob,
            customerType,
            customerGroupName,
            customerGroupId,
            company,
            channelId,
            department,
            staffId,
            relatedStaffId
        } = customerData as CustomerUpsertInfo;
        this.logger.log(`Update Customer Data- ${JSON.stringify(staffId)}`);
        let customerInfo = null;
        let customerEmail = email;
        customerInfo = await this.bcAgent.getCustomer({"email:in": customerEmail,"include": "attributes"});

        if(!customerEmail){
            const staffData = await this.prisma.customer.findFirst({
                where: {staff_id: staffId},
            })

            console.log(`DB staffData - ${staffData.bc_customer_id}`)

            if(staffData != null){
                customerInfo = await this.bcAgent.getCustomer({"id:in": staffData.bc_customer_id,"include": "attributes"});
                customerEmail = customerInfo?.data[0].email;
            }else{
                customerEmail = `${staffId}@NOEMAIL.com`
            }
        }else{
            customerInfo = await this.bcAgent.getCustomer({"email:in": customerEmail,"include": "attributes"});
        }

        const customerAttributes = await this.bcAgent.getCustomerAttributes();
        const transformedCustomerAttributes = this.attributeHelper.transformCustomerAttributes(customerAttributes);
        const attributes = [];
        const DOB = (dob) ? this.dateHelper.convertDOB(dob) : "";

        if(customerInfo == null || (customerInfo.data && customerInfo.data.length == 0)){
            attributes.push({"attribute_id":transformedCustomerAttributes.CUSTOMER_TYPE, "attribute_value": customerType})

            if(memberProfileId != undefined && memberProfileId != null){
                attributes.push({"attribute_id":transformedCustomerAttributes.MEMBER_PROFILE_ID, "attribute_value": memberProfileId})
            }

            if(ffpNumber != undefined && ffpNumber != null){
                attributes.push({"attribute_id":transformedCustomerAttributes.FFP_NUMBER, "attribute_value": ffpNumber})
            }

            if(title != undefined && title != null){
                attributes.push({"attribute_id":transformedCustomerAttributes.TITLE, "attribute_value": title})
            }

            if(staffId != undefined && staffId != null){
                attributes.push({"attribute_id":transformedCustomerAttributes.STAFF_ID, "attribute_value": staffId})
            }

            if(department != undefined && department != null){
                attributes.push({"attribute_id":transformedCustomerAttributes.DEPARTMENT, "attribute_value": department})
            }      

            let phone = '';
            if (mobileNumber != null) {
                phone = countryCode == null ? `${mobileNumber}` : `${countryCode}${mobileNumber}`;
            }

            const body = [{
                "email": customerEmail,
                "first_name": firstName, 
                "last_name": lastName,
                "phone": phone,
                "attributes": attributes,
                "customer_group_id" : customerGroupId ?? 0,
                "origin_channel_id": channelId,
                "form_fields": [
                {
                    "name": "Middle Name",
                    "value": middleName ?? ""
                },
                {
                    "name": "DOB",
                    "value": DOB ?? ""                            
                }
                ]
            }]

            console.log(`createCustomerInput`)

            customerInfo = await this.bcAgent.createCustomer(body);
        }else{
            // NO SONAR
            // if(customerType != undefined && customerType != null ){
            //     const valueArr = this.attributeHelper.findValueByAttributeId(customerInfo.data[0].attributes, transformedCustomerAttributes.CUSTOMER_TYPE)
            //     if(valueArr.length == 0 || valueArr[0].attribute_value != customerType){
            //     attributes.push({"attribute_id":transformedCustomerAttributes.CUSTOMER_TYPE, "value": customerType, "customer_id":customerInfo.data[0].id})
            //     }        
            // }

            if(memberProfileId != undefined && memberProfileId != null ){
                const valueArr = this.attributeHelper.findValueByAttributeId(customerInfo.data[0].attributes, transformedCustomerAttributes.MEMBER_PROFILE_ID)
                if(valueArr.length == 0 || valueArr[0].attribute_value != memberProfileId){
                attributes.push({"attribute_id":transformedCustomerAttributes.MEMBER_PROFILE_ID, "value": memberProfileId, "customer_id":customerInfo.data[0].id})
                }        
            }

            if(ffpNumber != undefined && ffpNumber != null ){
                const valueArr = this.attributeHelper.findValueByAttributeId(customerInfo.data[0].attributes, transformedCustomerAttributes.FFP_NUMBER)
                if(valueArr.length == 0 || valueArr[0].attribute_value != ffpNumber){
                attributes.push({"attribute_id":transformedCustomerAttributes.FFP_NUMBER, "value": ffpNumber, "customer_id":customerInfo.data[0].id})
                }
            }

            if(title != undefined && title != null ){
                const valueArr = this.attributeHelper.findValueByAttributeId(customerInfo.data[0].attributes, transformedCustomerAttributes.TITLE)
                if(valueArr.length == 0 || valueArr[0].attribute_value != title){
                attributes.push({"attribute_id":transformedCustomerAttributes.TITLE, "value": title, "customer_id":customerInfo.data[0].id})
                }
            }

            if(department != undefined && department != null ){
                const valueArr = this.attributeHelper.findValueByAttributeId(customerInfo.data[0].attributes, transformedCustomerAttributes.DEPARTMENT)
                if(valueArr.length == 0 || valueArr[0].attribute_value != department){
                attributes.push({"attribute_id":transformedCustomerAttributes.DEPARTMENT, "value": department, "customer_id":customerInfo.data[0].id})
                }        
            }

            // NO SONAR
            // if(staffId != undefined && staffId != null ){
            //     const valueArr = this.attributeHelper.findValueByAttributeId(customerInfo.data[0].attributes, transformedCustomerAttributes.STAFF_ID)
            //     if(valueArr.length == 0 || valueArr[0].attribute_value != staffId){
            //     attributes.push({"attribute_id":transformedCustomerAttributes.STAFF_ID, "value": staffId, "customer_id":customerInfo.data[0].id})
            //     }
            // }

            // NO SONAR
            // if(relatedStaffId != undefined && relatedStaffId != null ){
            //     const valueArr = this.attributeHelper.findValueByAttributeId(customerInfo.data[0].attributes, transformedCustomerAttributes.RELATED_STAFF_ID)
            //     if(valueArr.length == 0 || valueArr[0].attribute_value != relatedStaffId){
            //     attributes.push({"attribute_id":transformedCustomerAttributes.RELATED_STAFF_ID, "value": relatedStaffId, "customer_id":customerInfo.data[0].id})
            //     }
            // }

            console.log("updateCustomerAttribute", attributes)
            
            if(attributes.length != 0){
                this.bcAgent.updateCustomerAttribute(attributes);
            }

            const customerBody = {}
            if(customerEmail != customerInfo.data[0].email){
                Object.assign(customerBody, {email: customerEmail});
            }

            if(firstName != null && firstName != customerInfo.data[0].first_name){
                Object.assign(customerBody, {first_name: firstName});
            }

            if(lastName != null && lastName != " " && lastName != customerInfo.data[0].last_name){
                Object.assign(customerBody, {last_name: lastName});
            }

            let phone = '';
            if (mobileNumber != null) {
                phone = countryCode == null ? `${mobileNumber}` : `${countryCode}${mobileNumber}`;
            }

            if(mobileNumber != null && phone != customerInfo.data[0].phone){
                Object.assign(customerBody, {phone: phone});
            }

            if(company != null && company != customerInfo.data[0].company){
                Object.assign(customerBody, {company: company});
            }

            if(customerGroupId != customerInfo.data[0].customer_group_id){
                Object.assign(customerBody, {customer_group_id: customerGroupId ?? 0});
            }

            console.log("updateCustomers")

            if(Object.keys(customerBody).length != 0){
                Object.assign(customerBody, {id: customerInfo.data[0].id, origin_channel_id: channelId});
                const updateCustomer = await this.bcAgent.updateCustomer([customerBody]);
                console.log("updateCustomer res")
            }
        }

        await this.prisma.customer.upsert({
            where: {bc_customer_id: customerInfo.data[0].id},
            update: {
                staff_id: staffId
            },
            create:{
                bc_customer_id: customerInfo.data[0].id,
                staff_id: staffId
            }
        })

        return customerInfo;
    }

    async getCustomerInfoById(customerId:number){
        const customerData = await this.bcAgent.getCustomer({"id:in": customerId,"include": "attributes"});
        const customerInfo = customerData.data[0]
        const customerAttributes = await this.bcAgent.getCustomerAttributes();
        const attributes:any = await this.matchCustomerAttributes(customerAttributes, customerData);
        const customerGroup = await this.bcAgent.getCustomerGroup(customerInfo.customer_group_id);

        return {
            id: customerInfo.id,
            email: customerInfo.email,
            firstName: customerInfo.first_name,
            lastName: customerInfo.last_name,
            phone: customerInfo.phone,
            company: customerInfo.last_name,
            customerGroupId: customerInfo.customer_group_id,
            customerGroupName: customerGroup.name,
            attributes
        };
    }

    async matchCustomerAttributes(customerAttributes: { data: any[]; }, customerInfo: { data: any[]; }) {
        // Create a mapping of attribute_id to attribute name for quick lookup
        const attributeMap = customerAttributes.data.reduce((map: { [x: string]: any; }, attr: { id: string | number; name: string; }) => {
          map[attr.id] = attr.name.trim(); // Trim in case of extra spaces in names
          return map;
        }, {});

        const customerData = customerInfo.data[0];
        const mappedAttributes = {};

        customerData.attributes.forEach((attr: { attribute_id: string | number; attribute_value: any; }) => {
            const attributeName = attributeMap[attr.attribute_id];
            if (attributeName) {
                mappedAttributes[attributeName] = attr.attribute_value;
            }
        });

        return mappedAttributes;
      }    
}