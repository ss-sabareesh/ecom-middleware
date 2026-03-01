import { forwardRef, Module } from '@nestjs/common';

import { AviosController } from './avios.controller';
import { AviosService } from './avios.service';
import { TransactionService } from './transaction/transaction.service';
import { HttpReqModule } from 'src/http-req/http-req.module';
import { BcAgentModule } from 'src/bc-agent/bc-agent.module';
import { UtilsModule } from 'src/common/utils/utils.module';
import { CpgModule } from 'src/cpg/cpg.module';


@Module({
  imports: [HttpReqModule, UtilsModule, BcAgentModule, forwardRef(() => CpgModule)],
  controllers: [AviosController],
  providers: [AviosService, TransactionService],
   exports: [TransactionService, AviosService],
})

export class AviosModule {}
