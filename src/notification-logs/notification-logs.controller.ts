import { Body, Controller, Post } from '@nestjs/common';
import { NotificationLogsService } from './notification-logs.service';

@Controller('notification-logs')
export class NotificationLogsController {
  constructor(
    private readonly notificationLogsService: NotificationLogsService,
  ) {}

  @Post()
  async receiveWebhook(@Body() payload: any) {

    console.log('Received webhook payload:', payload);

    const dto = {
      scope: payload.scope,
      type: payload.data?.type,
      dataId: String(payload.data?.id),
      hashId: payload.hash,
      currentStatus: payload.data?.status?.new_status_id || null,
    };

    const log = await this.notificationLogsService.createNotificationLog(dto);
    return {
      success: true,
      message: 'Notification log stored',
      log,
    };
  }

  @Post('retry-failed')
  async retryFailed() {
    await this.notificationLogsService.retryFailedNotifications();
    return { message: 'Retry process completed' };
  }
}
