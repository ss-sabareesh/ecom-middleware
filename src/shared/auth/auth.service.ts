import { Injectable, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpReqService } from 'src/http-req/http-req.service';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly httpReq:HttpReqService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService
  ) {}

  async getB2BToken(): Promise<string> {
    const clientId = this.configService.get<string>('CLIENT_ID');
    const clientSecret = this.configService.get<string>('CLIENT_SECRET');
    const tokenUrl = this.configService.get<string>('B2B_TOKEN_URL');
    const subscriptionKey = this.configService.get<string>('SUBSCRIPTION_KEY_AUTH');
    const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

    const body = new URLSearchParams();
    body.append('grant_type', 'authorization_code');

    try {

      const headers = {
        Authorization: `Basic ${basicAuth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'Ocp-Apim-Subscription-Key': subscriptionKey,
      }

      this.logger.log(`Generating new B2B token`);
      const response = await this.httpReq.post(tokenUrl, headers, body, true);
      
      await this.prisma.apiLog.create({
          data: {
              entity: "B2BToken",
              reference_id: null,
              payload_name: "get-loyalty-b2b-token",
              url: tokenUrl,
              request_payload: JSON.stringify(body),
              response_payload: (!response?.access_token || response.access_token == null) ? JSON.stringify({response: response}) : null,
          },
      }).catch(error => console.error(`Error saving B2BToken:`, error, response))

      return response.access_token;
    } catch (error) {
      console.log(error)
      const errorResponse =
        error?.response?.data ||
        error?.response?.error ||
        error.message ||
        'Unknown error';
      const status =
        error?.response?.status ||
        error?.status ||
        HttpStatus.INTERNAL_SERVER_ERROR;
      throw new HttpException(
        {
          message: 'Failed to fetch B2B token',
          error: errorResponse,
          isError: true,
        },
        status,
      );
    }
  }

  // async getB2CToken(code: string): Promise<string> {
  //   const clientId = this.configService.get<string>('CLIENT_ID');
  //   const clientSecret = this.configService.get<string>('CLIENT_SECRET');
  //   const tokenUrl = this.configService.get<string>('B2C_TOKEN');
  //   const authKey = this.configService.get<string>('SUBSCRIPTION_KEY_AUTH');

  //   const headers = {
  //     'Content-Type': 'application/json',
  //     'Ocp-Apim-Subscription-Key': authKey,
  //   };
  //   this.logger.log(`code ${code}`);

  //   const body = new URLSearchParams();
  //   body.append('grant_type', 'authorization_code');
  //   body.append('code', code);
  //   body.append('client_id', clientId);
  //   body.append('client_secret', clientSecret);
  //   body.append('auth_code', 'bGxvYXpmV1grSHUrajBPak96dGFyRlppNDQzMnQ0MkdNelFuOWZMb2w3WT0');

  //   try {
  //     const response = await this.httpService.axiosRef.post(tokenUrl, body, {
  //       headers,
  //     });
  //     this.logger.log(`Response: ${JSON.stringify(response.data)}`);

  //     if (response.data?.errorObject?.length > 0) {
  //       throw new HttpException(
  //         {
  //           message: 'Failed to fetch B2C token',
  //           error: response.data,
  //           isError: true,
  //         },
  //         HttpStatus.BAD_REQUEST,
  //       );
  //     } else {
  //       return response.data.access_token;
  //     }
  //   } catch (error) {
  //     const errorResponse =
  //       error?.response?.data ||
  //       error?.response?.error ||
  //       error.message ||
  //       'Unknown error';
  //     const status =
  //       error?.response?.status ||
  //       error?.status ||
  //       HttpStatus.INTERNAL_SERVER_ERROR;

  //     throw new HttpException(
  //       {
  //         message: 'Failed to fetch B2C token',
  //         error: errorResponse,
  //         isError: true,
  //       },
  //       status,
  //     );
  //   }
  // }
}
