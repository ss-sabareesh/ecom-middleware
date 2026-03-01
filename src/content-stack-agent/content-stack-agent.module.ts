import { Module } from '@nestjs/common';
import { ContentStackAgentController } from './content-stack-agent.controller';
import { ContentStackAgentService } from './content-stack-agent.service';
import { HttpReqModule } from 'src/http-req/http-req.module';
import { BcAgentModule } from 'src/bc-agent/bc-agent.module';

@Module({
  imports: [
    HttpReqModule,
    BcAgentModule
  ],
  controllers: [ContentStackAgentController],
  providers: [ContentStackAgentService],
  exports: [ContentStackAgentService]
})
export class ContentStackAgentModule {}
