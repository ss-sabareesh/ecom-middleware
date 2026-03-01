import { Module } from '@nestjs/common';
import { DsdService } from './dsd.service';
import { DsdController } from './dsd.controller';
import { BcAgentModule } from '../bc-agent/bc-agent.module';
import { UtilsModule } from "src/common/utils/utils.module";
import { HttpReqModule } from '../http-req/http-req.module';
import { PrismaModule } from 'src/prisma/prisma.module';

@Module({
  imports:[BcAgentModule, UtilsModule, HttpReqModule, PrismaModule],
  providers: [DsdService],
  controllers: [DsdController],
  exports: [DsdService]
})
export class DsdModule {}
