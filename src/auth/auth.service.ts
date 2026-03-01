import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { randomBytes } from 'crypto';
import { Prisma } from '@prisma/client';
import { CryptoHelpers } from 'src/common/utils/crypto.helpers';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cryptoHelper:CryptoHelpers,
  ) {}
  
  async validateApiKey(headerData:{apiKey: string}) {
    const apiKeys: string[] = [];
    const encyptedApiKey = await this.cryptoHelper.encrypt(headerData.apiKey, false) 
    const result = await this.prisma.apiKey.findMany({
      where: { api_key: encyptedApiKey },
      select: { api_key: true },
    });

    result.forEach((keys: any) => {
      apiKeys.push(keys.api_key);
    });

    return apiKeys.find((apiK) => apiK === encyptedApiKey);
  }

  async generateApiKey(email: string) {
    try {
      const generateRandom = randomBytes(18).toString('hex');
      const apiKeyRes = await this.prisma.apiKey.create({
        data: {
          email: email,
          api_key: await this.cryptoHelper.encrypt(generateRandom, false),
        },
        select: { api_key: true },
      });

      if(apiKeyRes?.api_key){
        return {apiKey: generateRandom};
      }else{
        return apiKeyRes;
      }
      
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        // P2002 Unique constraint failed on the {constraint}
        if (error.code === 'P2002' || error.code === 'P2022') {
          throw new ForbiddenException('Credential Taken');
        } else {
          throw new HttpException(error, HttpStatus.UNPROCESSABLE_ENTITY);
        }
      } else {
        if(error?.response?.data){
          throw new HttpException(error.response.data, error.response.status);          
        }else{
          throw new HttpException(error, HttpStatus.UNPROCESSABLE_ENTITY);
        }
      }
    }
  }
}