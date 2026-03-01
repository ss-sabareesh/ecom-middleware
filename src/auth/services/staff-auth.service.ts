import {
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BcAgentService } from '../../bc-agent/bc-agent.service';
import { DsdService } from 'src/dsd/dsd.service';
import { CustomersService } from 'src/customers/customers.service';
import { CustomerUpsertInfo } from 'src/customers/interfaces/customer.interface';

@Injectable()
export class StaffAuthService {
  constructor(
    private readonly config: ConfigService,
    private readonly bcAgent: BcAgentService,
    private readonly dsdService: DsdService,
    private readonly customerService:CustomersService
  ) {}

  //***************** Only AD LOGIN USERS UPSERT *************************//
  async staffSignIn(user: any, onlyUpsert: boolean = false):Promise<any>{
    let customerGroupName = "QRL1";
    let customerGroupId = null;
    const customerType = 'staff'
    let staffId = null;
    let customerInfo = null;
    let customerEmail = user?.email;

    const hasAlphabets = /[a-zA-Z]/.test(user.staffId);
    console.log(`hasAlphabets- ${hasAlphabets}`)
    if(hasAlphabets && this.config.get('NODE_ENV') !== 'production'){
      staffId = this.config.get('TESTING_STAFF_ID')
    }else{
      staffId = user.staffId
    } 
    
    console.log(`staffID - ${JSON.stringify({"userStaffID": user.staffId, staffId})}`);

    try {
      const {error, status, quotaList} = await this.dsdService.getStaffQuota(staffId)
      if(status == true){
        customerGroupName = quotaList[0].infoCodeId;
        console.log('quotaList status -', status, error)
      }
    } catch (error) {
       console.error("Failed to fetch staff quota", error)
    }
    
    const customerGroup = await this.bcAgent.getAllCustomerGroup({"name":customerGroupName})
    if(customerGroup[0] != undefined){
      customerGroupId = customerGroup[0].id;
    }else{
      console.log("Create customer group")
      const customerGroup = await this.bcAgent.createCustomerGroup({"name":customerGroupName})
      customerGroupName = customerGroup.name;
      customerGroupId = customerGroup.id;
    }
   
    console.log(`customer group - ${JSON.stringify({customerGroupName, customerGroupId})}`)

    const info = {
      firstName: user.firstName,
      lastName: user.lastName,
      middleName: null,
      email: customerEmail,
      memberProfileId: null,
      ffpNumber: null,
      title: (user.title) ? user.title : null,
      countryCode: null,
      mobileNumber: user.phone,
      dob: null,
      customerType,
      customerGroupName,
      customerGroupId,
      company: user.company,
      channelId: parseInt(this.config.get('STAFF_BC_CHANNEL_ID')),
      department:(user.department) ? user.department : null,
      staffId: (user.staffId) ? user.staffId : null,
      relatedStaffId: user.relatedStaffId ?? null
    } as CustomerUpsertInfo

    try {
      customerInfo = await this.customerService.customerUpsert(info);
      const email = customerInfo.data[0].email;
      const bcCustomerId = customerInfo.data[0].id;
      const qdfId =  staffId;
      const sub = user.firstName
      const iss = user.issuer;

      const payload = {
          bcCustomerId,
          email,
          qdfId,
          customerType,
          customerGroupId,
          customerGroupName,
          sub,
          iss
      }
      
      if(onlyUpsert == true){
        return {
          message: 'upsertCompleted',
          data: customerInfo
        }
      }

      // NO SONAR
      // console.log(`payload - ${JSON.stringify(payload)}`)
      // const token = await this.authToken.getTokens(payload,1440)
      // return {
      //   token: await this.cryptoHelper.encrypt(token)
      // }    
    }catch(error){
      throw new HttpException({message: 'Staff login failed', error}, HttpStatus.BAD_REQUEST)
    }
  }

  //***************** Only PEOPLEX LOGIN USER UPSERT ********************//
  async peoplexUser(data:{customerEmail: string, staffId: string, name: string, firstName: string, lastName: string, company?: any, phone?: any, title?: any, department?: any, customerType?: any, relatedStaffId?:any}, onlyUpsert: boolean = false){
    const {customerEmail, staffId, name, firstName, lastName, company, phone, title, department, customerType, relatedStaffId} = data;
    let customerInfo = await this.bcAgent.getCustomer({"email:in": customerEmail});
    let payload = {}
    let customerGroupName = "QRL1";
    let customerGroupId = null;
    
    const customerGroup = await this.bcAgent.getAllCustomerGroup({"name":customerGroupName})
    if(customerGroup[0] != undefined){
      customerGroupId = customerGroup[0].id;
    }else{
      const customerGroup = await this.bcAgent.createCustomerGroup({"name":customerGroupName})
      customerGroupName = customerGroup.name;
      customerGroupId = customerGroup.id;
    }

    const info = {
      firstName: firstName,
      lastName: lastName,
      middleName: null,
      email: customerEmail,
      memberProfileId: null,
      ffpNumber: null,
      title: title ?? null,
      countryCode: null,
      mobileNumber: phone ?? null,
      dob: null,
      customerType: customerType ?? 'staff',
      customerGroupName,
      customerGroupId,
      company: company ?? null,
      channelId: parseInt(this.config.get('STAFF_BC_CHANNEL_ID')),
      department: department ?? null,
      staffId,
      relatedStaffId: relatedStaffId ?? null
    } as CustomerUpsertInfo

    try {
      customerInfo = await this.customerService.customerUpsert(info);
      const email = customerInfo.data[0].email;
      const bcCustomerId = customerInfo.data[0].id;
      const qdfId =  staffId;
      const sub = firstName
      const iss = 'QDFMW';

      payload = {
          bcCustomerId,
          email,
          qdfId,
          customerType,
          customerGroupId,
          customerGroupName,
          sub,
          iss
      }
    }catch(error){
      throw new HttpException({message: 'Staff login failed', error}, HttpStatus.BAD_REQUEST)
    }

    if(onlyUpsert == true){
      return {
        message: 'upsertCompleted',
        data: customerInfo
      }
    }

    // NO SONAR
    // console.log(`payload - ${JSON.stringify(payload)}`)
    // const token = await this.authToken.getTokens(payload,1440)
    // return {
    //   token: await this.cryptoHelper.encrypt(token)
    // }
  }
}