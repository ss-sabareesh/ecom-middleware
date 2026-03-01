import { forwardRef, Module } from '@nestjs/common';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { BcAgentModule } from '../bc-agent/bc-agent.module';
import { HttpReqModule } from '../http-req/http-req.module';
import { DsdModule } from '../dsd/dsd.module';
import { CpgModule } from 'src/cpg/cpg.module';
import { UtilsModule } from 'src/common/utils/utils.module';
import { ReturnsRefundModule } from 'src/returns-refund/returns-refund.module';
import { AviosModule } from 'src/avios/avios.module';
import { MailerModule } from 'src/mailer/mailer.module';
import { WebhooksModule } from 'src/webhooks/webhooks.module';
@Module({
  imports: [BcAgentModule, HttpReqModule, DsdModule, CpgModule, UtilsModule, ReturnsRefundModule, AviosModule, MailerModule, WebhooksModule, WebhooksModule],
  controllers: [OrdersController],
  providers: [OrdersService],
  exports: [OrdersService]
})
export class OrdersModule {}
