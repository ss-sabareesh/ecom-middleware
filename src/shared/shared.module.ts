import { Global, Module } from '@nestjs/common';
import { AuthService } from './auth/auth.service';
import { HttpReqModule } from 'src/http-req/http-req.module';

@Global()
@Module({
  imports: [HttpReqModule], 
  providers: [AuthService], 
  exports: [AuthService], 
})
export class SharedModule {}
