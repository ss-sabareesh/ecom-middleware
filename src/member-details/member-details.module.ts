import { Module } from '@nestjs/common';
import { MemberDetailsController } from './member-details.controller';
import { MemberDetailsService } from './member-details.service';
import { HttpReqModule } from 'src/http-req/http-req.module';

@Module({
  imports:[HttpReqModule],
  controllers: [MemberDetailsController],
  providers: [MemberDetailsService],
  exports: [MemberDetailsService]
})
export class MemberDetailsModule {}
