import { Module } from '@nestjs/common';
import { HttpReqService } from './http-req.service';
import { HttpModule } from '@nestjs/axios';
import * as https from 'https';
@Module({
  imports: [
    HttpModule.registerAsync({
      useFactory: () => ({
        timeout: 30000,
        maxRedirects: 5,
        httpsAgent: new https.Agent({
          rejectUnauthorized: false,
          requestCert: false
        }),
        proxy: false
      }),    
    }),
  ],  
  providers: [HttpReqService],
  exports:[HttpReqService]
})
export class HttpReqModule {}
