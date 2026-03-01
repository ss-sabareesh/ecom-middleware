import { Module } from '@nestjs/common';
import { ReturnsRefundController } from './returns-refund.controller';
import { ReturnsService } from './returns.service';
import { BcAgentModule } from 'src/bc-agent/bc-agent.module';
import { PrismaModule } from 'src/prisma/prisma.module';
import { UtilsModule } from 'src/common/utils/utils.module';
import { RefundService } from './refund.service';
import { DsdRefundService } from './refund-methods/dsd.service';
import { CpgRefundService } from './refund-methods/cpg.service';
import { PaylaterRefundService } from './refund-methods/paylater.service';
import { CpgModule } from 'src/cpg/cpg.module';
import { DsdModule } from 'src/dsd/dsd.module';
import { HttpReqModule } from 'src/http-req/http-req.module';
import { AviosRefundService } from './refund-methods/avios.service';
import { AviosModule } from 'src/avios/avios.module';

@Module({
  imports:[PrismaModule, BcAgentModule, UtilsModule, HttpReqModule, DsdModule, CpgModule, AviosModule],
  controllers: [ReturnsRefundController],
  providers: [ReturnsService, RefundService, DsdRefundService, CpgRefundService, PaylaterRefundService, AviosRefundService],
  exports: [DsdRefundService, CpgRefundService, PaylaterRefundService, AviosRefundService]
})
export class ReturnsRefundModule {}