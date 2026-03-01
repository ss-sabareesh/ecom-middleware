import { Module } from '@nestjs/common';
import { CpgController } from './cpg.controller';
import { CpgService } from './cpg.service';
import { BcAgentModule } from '../bc-agent/bc-agent.module';
import { HttpModule } from '@nestjs/axios';
import { HttpReqModule } from '../http-req/http-req.module';
import { UtilsModule } from 'src/common/utils/utils.module';
import { AviosModule } from 'src/avios/avios.module';

@Module({
  imports: [BcAgentModule, HttpModule, HttpReqModule, UtilsModule, AviosModule],
  controllers: [CpgController],
  providers: [CpgService],
  exports: [CpgService]
})
export class CpgModule {}
