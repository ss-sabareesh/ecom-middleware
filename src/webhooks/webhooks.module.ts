import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { WebhooksService } from './webhooks.service';
import { WebhooksController } from './webhooks.controller';
import { MailerModule } from 'src/mailer/mailer.module';
import { BcAgentModule } from 'src/bc-agent/bc-agent.module';
import { WebhookVerificationMiddleware } from './middleware/webhookVerification.middleware';
import { InvoicePDFModule } from 'src/invoice-pdf/invoice-pdf.module';
import { DsdModule } from 'src/dsd/dsd.module';

@Module({
  controllers: [WebhooksController],
  providers: [WebhooksService],
  imports: [MailerModule, BcAgentModule, InvoicePDFModule, DsdModule],
  exports: [WebhooksService]
})
export class WebhooksModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(WebhookVerificationMiddleware)
      .forRoutes('webhook');
  }
}
