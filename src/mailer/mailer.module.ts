import { Module } from '@nestjs/common';
import { MailerService } from './mailer.service';
import { InvoicePDFModule } from '../invoice-pdf/invoice-pdf.module';
import { HttpReqModule } from 'src/http-req/http-req.module';

@Module({
  imports: [InvoicePDFModule, HttpReqModule],
  providers: [MailerService],
  exports: [MailerService],
})
export class MailerModule {}
