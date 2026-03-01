import {
  HttpStatus,
  Injectable,
  Scope,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { CustomersService } from 'src/customers/customers.service';
import * as argon2 from 'argon2';
import { AuthTokenPayload } from '../interfaces/auth.interface';

@Injectable({scope: Scope.REQUEST})
export class AuthTokenService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly customerService:CustomersService
  ) {}
  async refreshToken(user: any, onlyValidate: boolean = false) {
    try{
      const { iat, exp, aud, refreshToken, ...otherData  } = user;
      const userRefreshToken = await this.prisma.customer.findFirst({
        where: {bc_customer_id: user.bcCustomerId},
        select: {refresh_token: true}
      })

      const customer = await this.customerService.getCustomerInfoById(user.bcCustomerId);
            
      if (!userRefreshToken || !userRefreshToken.refresh_token){
        throw new UnauthorizedException('Access Denied');
      }

      // console.log('tableRefreshToken', userRefreshToken.refresh_token)
      // console.log('FE Refresh Token',refreshToken);

      const refreshTokenMatches = await argon2.verify(
        userRefreshToken.refresh_token,
        refreshToken,
      );

      console.log("refreshTokenMatches", refreshTokenMatches)

      if (refreshTokenMatches == false) {
        throw new UnauthorizedException('Access Denied, Access Denied, RF Token Mismatch');
      }

      // if(onlyValidate == true){
      //   return {statusCode: HttpStatus.OK, message: "Validation Success", isError: false}
      // }

      let qdfId = null;
      if(customer?.attributes?.CUSTOMER_TYPE == 'pax'){
        qdfId = customer?.attributes?.MEMBER_PROFILE_ID;
      }else if(customer?.attributes?.CUSTOMER_TYPE == 'staff'){
        qdfId = customer?.attributes?.STAFF_ID;
      }else if(customer?.attributes?.CUSTOMER_TYPE == 'friends_family'){
        qdfId = customer?.attributes?.RELATED_STAFF_ID;
      }

      const payload = {
        bcCustomerId: customer.id,
        email: customer.email,
        qdfId,
        customerType: customer?.attributes?.CUSTOMER_TYPE,
        firstName: customer.firstName,
        lastName: customer.lastName,
        ...(customer?.attributes?.CUSTOMER_TYPE == 'friends_family' && { relatedStaffId: customer?.attributes?.RELATED_STAFF_ID }),
        ...(customer?.attributes?.CUSTOMER_TYPE == 'friends_family' && { isConsented: true }),
      }  

      const token = await this.getTokens(payload, 1440);
      
      return { statusCode: HttpStatus.OK, message: "Validation Success", isError: false, token };
    }catch(error){
      throw error;
    }
  }

  async updateRefreshToken(userId: any, refreshToken: string) {
    const hashedRefreshToken = await argon2.hash(refreshToken);
    const updatedCustomer = await this.prisma.customer.update({
      where: {bc_customer_id: userId},
      data:{
        refresh_token: hashedRefreshToken
      },
      select: {bc_customer_id: true}
    })
    console.log('Updated refresh token for userId:', userId);
  }

  async getTokens(payload: AuthTokenPayload, expiry: number) {
    let qdfId = payload.qdfId;
    let accessTokenExpiry = this.config.get('PAX_ACCESS_TOKEN_EXPIRY');
    let refreshTokenExpiry = this.config.get('REFRESH_TOKEN_EXPIRY');
    
    if(payload.customerType == 'staff'){
      const hasAlphabets = /[a-zA-Z]/.test(qdfId);
      console.log(`hasAlphabets- ${hasAlphabets}`)
      if(hasAlphabets && this.config.get('NODE_ENV') !== 'production'){
        qdfId = this.config.get('TESTING_STAFF_ID')
      }
      accessTokenExpiry = this.config.get('DUKKAN_ACCESS_TOKEN_EXPIRY');
    }

    const refreshPayload = {
      bcCustomerId: payload.bcCustomerId,
      sub: payload.firstName,
      typ: "refresh",
      iss: "QDFMW",
    }

    const accessPayload = {
      bcCustomerId: payload.bcCustomerId,
      email: payload.email,
      qdfId,
      customerType: payload.customerType,
      sub: payload.firstName,
      firstName: payload.firstName,
      lastName: payload.lastName,
      ...(payload?.relatedStaffId && { relatedStaffId: payload.relatedStaffId }),
      iss: "QDFMW",
    }

    const [accessToken, refreshToken] = await Promise.all([
      this._signJWT({ ...accessPayload, typ: "access" }, accessTokenExpiry),
      this._signJWT({ ...refreshPayload, typ: "refresh" }, refreshTokenExpiry, this.config.get('JWT_REFRESH_SECRET'))
    ]);

    await this.updateRefreshToken(payload.bcCustomerId, refreshToken);

    const tokenPayload = {
      sub: 'token',
      iss: 'QDFMW',
      customertype: payload.customerType,
      accessToken,
      refreshToken,
    }

    console.log(tokenPayload);

    return await this._signJWT(tokenPayload, 2);
  }

  async _signJWT(payload: object, expiry = 20, jwtSecret = this.config.get('JWT_SECRET')){
    // const jwtSecret = this.config.get('JWT_SECRET');
    try{
      const token = await this.jwt.signAsync(payload, {
        secret: jwtSecret,
        expiresIn: `${expiry}m`,
      });
      return token;
    }catch(error){
      console.log(error)
    }
  }
}

export interface ReturnToken {
  token: string;
}

export interface CustomerInfo{
  firstName: string;
  lastName: string;
  middleName: string | null;
  email: string;
  memberProfileId: string | null;
  ffpNumber: string | null;
  title: string | null;
  countryCode: string | null;
  mobileNumber: string | null;
  dob: string | null;
  customerType: string,
  customerGroupName: string,
  customerGroupId: number,
  company: string | null,
  channelId:  number,
  department: string | null,
  staffId: string | null
}