import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpReqService } from 'src/http-req/http-req.service';

@Injectable()
export class MemberDetailsService {
    private clientId: string;
    private clientSecret: string;
    private memeberApiDomain: string;
    private b2cTokenApi: string;
    private getMemberDetailsApi: string;
    private headers: object;
    private memberKey:string;
    private authKey:string;
    private partnerCode:string;
    private matchMemberProfileDataApi:string;

    constructor(
        private httpReq:HttpReqService,
        private config:ConfigService
    ){
        this.clientId = config.get('CLIENT_ID');
        this.clientSecret = config.get('CLIENT_SECRET');
        this.memeberApiDomain = config.get('MEMBER_API_DOMAIN');
        this.b2cTokenApi = config.get('B2C_TOKEN');
        this.getMemberDetailsApi = config.get('GET_MEMBER_DETAILS');
        this.matchMemberProfileDataApi = config.get('MATCH_MEMBER_DATA');        
        this.memberKey = config.get("SUBSCRIPTION_KEY_MEMBER_DETAILS");
        this.authKey = config.get("SUBSCRIPTION_KEY_AUTH");
        this.partnerCode = config.get("PARTNER_CODE");
        this.headers = {            
            'Content-Type': "application/json"
        };
    }

    async getMemberInformation(data): Promise<any>{
        const code = data.code;
        const headerSubscriptionKey = {'Ocp-Apim-Subscription-Key': this.authKey}; 
        Object.assign(this.headers, headerSubscriptionKey);

        const body = {
            "grant_type": "authorization_code",
            "code": code,
            "client_id": this.clientId,
            "client_secret": this.clientSecret
        }

        const tokenRes = await this.getB2CToken(body)
        
        if(tokenRes?.access_token){
            const headers = {'Ocp-Apim-Subscription-Key': this.memberKey, "Authorization": `Bearer ${tokenRes?.access_token}`}; 
            Object.assign(this.headers, headers);

            const memberBody = {
                "partnerCode": this.partnerCode
            }

            const memRes = await this.getMemberDetail(memberBody);

            if(memRes?.memberProfileId){
                if(data?.include == 'validate-user'){
                    const matchBody = {
                        "memberProfileId ": memRes.memberProfileId,
                        "lastName":data.lastName,
                        "dob": data.customerDob
                    }
        
                    const matchResult = await this.matchMemebrProfileData(matchBody);
                    if(matchResult.toLowerCase() == true){
                        return {
                            statusCode: HttpStatus.OK,
                            isError: false,
                            message:"member_details",
                            data: memRes
                        }
                    }else{
                        return {
                            statusCode: HttpStatus.OK,
                            isError: true,
                            message:"member_details_not_match",
                            data: memRes
                        }
                    }
                }

                return {
                    statusCode: HttpStatus.OK,
                    isError: false,
                    message:"member_details",
                    data: memRes
                }
            }

            return {
                statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
                isError: true,
                message:"member_details_failed",
                data: memRes
            }
        }else{
            return {
                statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
                isError: true,
                message:"member_details_token_failed",
                data: tokenRes
            }            
        }
    }

    async getB2CToken(body:object){
        const url = this.b2cTokenApi;
        return await this.httpReq.post(url,this.headers,body,true);
    }

    async getMemberDetail(body:object){
        const url = this.getMemberDetailsApi;
        return await this.httpReq.post(url,this.headers,body,true);
    }

    async matchMemebrProfileData(body:object){
        const url = this.matchMemberProfileDataApi;
        return await this.httpReq.post(url,this.headers,body,true);
    }
}
