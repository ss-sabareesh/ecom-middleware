import { Module } from '@nestjs/common';
import { NotificationLogsService } from './notification-logs.service';
import { NotificationLogsController } from './notification-logs.controller';
import { WebhooksModule } from 'src/webhooks/webhooks.module';
import { BcAgentModule } from 'src/bc-agent/bc-agent.module';

@Module({
  controllers: [NotificationLogsController],
  providers: [NotificationLogsService],
  imports: [WebhooksModule, BcAgentModule],
})
export class NotificationLogsModule {}
