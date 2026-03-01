import { Module } from '@nestjs/common';
import { BlogXMLController } from './blog-xml.controller';
import { BlogXMLService } from './blog-xml.service';
import { ContentStackAgentModule } from 'src/content-stack-agent/content-stack-agent.module';

@Module({
  imports: [ContentStackAgentModule],
  controllers: [BlogXMLController],
  providers: [BlogXMLService],
})
export class BlogXMLModule {}
