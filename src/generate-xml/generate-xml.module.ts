import { Module } from '@nestjs/common';
import { GenerateXMLController } from './generate-xml.controller';
import { GenerateXMLService } from './generate-xml.service';
import { ContentStackAgentModule } from 'src/content-stack-agent/content-stack-agent.module';
import { BcAgentModule } from 'src/bc-agent/bc-agent.module';

@Module({
  imports: [ContentStackAgentModule, BcAgentModule],
  controllers: [GenerateXMLController],
  providers: [GenerateXMLService],
})
export class GenerateXMLModule {}
