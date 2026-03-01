import { Module } from '@nestjs/common';
import { InvoicePDFController } from './invoice-pdf.controller';
import { InvoicePDFService } from './invoice-pdf.service';
import { BcAgentModule } from '../bc-agent/bc-agent.module';
import { TranslationService } from './translation.service';

@Module({
  imports: [BcAgentModule],
  controllers: [InvoicePDFController],
  providers: [InvoicePDFService, TranslationService],
  exports: [InvoicePDFService, TranslationService]
})
export class InvoicePDFModule {}