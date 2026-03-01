import {
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import { BcAgentService } from '../../bc-agent/bc-agent.service';
import { PaxAuthDto } from './../dto/auth.dto';
import { MemberDetailsService } from 'src/member-details/member-details.service';
import { CustomersService } from 'src/customers/customers.service';
import { AuthTokenPayload } from '../interfaces/auth.interface';
import { AuthTokenService } from './auth-token.service';
import { CustomerUpsertInfo } from 'src/customers/interfaces/customer.interface';

@Injectable()
export class PaxAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly bcAgent: BcAgentService,
    private readonly memberService: MemberDetailsService,
    private readonly customerService:CustomersService,
    private readonly authToken: AuthTokenService,    
  ) {}

  async paxSignIn(req:PaxAuthDto): Promise<any> {
    /* CONST VARIABLE DECLARATIONS */
    const {code, lang} = req;
    const customerType = 'pax';

    /* CALLING MEMBER API FUNCTION TO GET THE CUSTOMER INFOMRATION */
    const memberInfoRes = await this.memberService.getMemberInformation({code});
    
    /* REUSABLE VARIABLE DECLARATIONS */
    let customerInfo = null;
    let customerGroupId = null;
    let customerGroupName = 'BG'
    
    console.log('memberInfoRes', JSON.stringify(memberInfoRes?.isError))
    
    if(memberInfoRes?.isError){
      let message = 'Pax Login Failed';
      if(memberInfoRes?.data?.errorObject && memberInfoRes.data.errorObject.length > 0){
        if(memberInfoRes.data.errorObject[0]?.errorDescription){
          message = memberInfoRes.data.errorObject[0].errorDescription
        }else if(memberInfoRes.data.errorObject[0]?.errorName == 'FFP_OAUTH2_CODE_EXPRD'){
          message = 'Authorization code expired'
        }else if(memberInfoRes.data.errorObject[0]?.errorName == 'FFP_OAUTH2_CODE_INV'){
          message = 'Invalid authorization code'
        }else if(memberInfoRes.data.errorObject[0]?.errorName == 'INVALID_CREDENTIALS'){
          message = 'Invalid credentials'
        }else if(memberInfoRes.data.errorObject[0]?.errorName == 'FFP_OAUTH2_RQST_INV'){
          message = 'Request invalid'
        }else if(memberInfoRes.data.errorObject[0]?.errorName == 'FFP_OAUTH2_INV_GRANT_TYPE'){
          message = 'Invalid grant type'
        }
      }
      throw new HttpException({statusCode: HttpStatus.OK, message: message, isError: true, error: memberInfoRes.data}, HttpStatus.OK)
    }

    const {memberProfileId, title, firstName, middleName, lastName, dob, emailId, ffpNumber, status, tier, countryCode, mobileNumber} = memberInfoRes?.data;    
    customerGroupName = tier;
    const customerGroup = await this.bcAgent.getAllCustomerGroup({"name":customerGroupName})
    if(customerGroup[0] != undefined){
      customerGroupId = customerGroup[0].id;
    }else{
      console.log("Create customer group")
      const customerGroup = await this.bcAgent.createCustomerGroup({"name":customerGroupName})
      console.log(customerGroup)
      customerGroupName = customerGroup.name;
      customerGroupId = customerGroup.id;
    }

    const info = {
      firstName,
      lastName,
      middleName,
      email: emailId,
      memberProfileId,
      ffpNumber,
      title,
      countryCode,
      mobileNumber,
      dob,
      customerType,
      customerGroupName,
      customerGroupId,
      company: null,
      channelId: parseInt(this.config.get('PAX_BC_CHANNEL_ID')),
      department: null,
      staffId: null
    } as CustomerUpsertInfo

    try {
      customerInfo = await this.customerService.customerUpsert(info);
      console.log('customer upsert return info', JSON.stringify(customerInfo.data[0].id))

      await this.prisma.customer.upsert({
        where: {bc_customer_id: customerInfo.data[0].id},
        update: {
          avios_id: info.memberProfileId
        },
        create:{
            bc_customer_id: customerInfo.data[0].id,
            avios_id: info.memberProfileId
        }
      })

      if(customerInfo.data[0].email == emailId){
        const email = customerInfo.data[0].email;
        const bcCustomerId = customerInfo.data[0].id;
        const qdfId =  info.memberProfileId;

        const payload = {
            bcCustomerId,
            email,
            qdfId,
            customerType,
            ffpNumber,
            firstName: info.firstName
        } as AuthTokenPayload

        console.log(`payload - ${JSON.stringify(bcCustomerId)}`)
        return {
          statusCode: HttpStatus.OK,
          message: 'login_successfully',
          isError: false,
          data: {
            token: await this.authToken.getTokens(payload, 20)
          }
        };
      }else{
        return customerInfo;
      }
    } catch (error) {
      if(error.response != undefined){
        console.log(error.response.data, error.response.status)
        throw new HttpException({statusCode: error.response.status, message:'Pax Login Failed', isError: true, error: error.response.data}, error.response.status)
      }
      console.log(JSON.stringify(error))
       throw new HttpException(error, 400, {cause: new Error(error.data)}) 
    }
  }
}