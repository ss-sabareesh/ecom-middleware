import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateNotificationLogDto } from './dto/create-notification-log.dto';
import { WebhooksService } from 'src/webhooks/webhooks.service';
import { BcAgentService } from 'src/bc-agent/bc-agent.service';
import { BcOrderStatus } from 'src/bc-agent/bc-agent.module';

@Injectable()
export class NotificationLogsService {
  constructor(
    private prisma: PrismaService,
    private readonly webhookService: WebhooksService,
    private bcAgent: BcAgentService,
  ) {}

  private readonly logger = new Logger();

  private async processNotification(log: any) {
    try {
      if (log.type === 'order') {
        await this.webhookService.processOrderWebhook(log);
      } else if (log.type === 'cart') {
        await this.webhookService.processCartWebhook(log);
      } else if (log.type === 'review-rating') {
        await this.webhookService.processReviewRatingWebhook(log);
      }
    } catch (err) {
      console.error('Notification processing failed:', err.message);
    }
  }

  private async formatCustomStatus(customStatus: string) {
    const statusMap: Record<string, string> = {
      COMPLETED: 'Completed',
      CANCELLED: 'Cancelled',
      REFUNDED: 'Refunded',
      PARTIALLY_REFUNDED: 'Partially Refunded',
      AWAITING_PICKUP: 'Awaiting Pickup',
      DISPUTED: 'Having an Issue',
      AWAITING_FULFILLMENT: 'New Order',
    };

    return statusMap[customStatus] || customStatus;
  }

  async createNotificationLog(body: any) {
    try {
      let orderData;
      if (body.type === 'order') {
        orderData = await this.bcAgent.getAnOrder(body.dataId);
      }
      let notificationLog;

      const allowedStatuses = [10, 8, 5, 4, 14, 11, 13];
      if (
        body.type === 'order' &&
        allowedStatuses.includes(orderData?.status_id)
      ) {
        notificationLog = await this.prisma.notificationLogs.create({
          data: {
            scope: body.scope,
            type: body.type,
            currentStatus: await this.formatCustomStatus(
              BcOrderStatus[body.currentStatus],
            ),
            dataId: body.dataId,
            isProcessed: false,
            hashId: body.hashId,
          },
        });

        console.log('Notification log created:', notificationLog);
      } else if (body.type === 'cart') {
        notificationLog = await this.prisma.notificationLogs.create({
          data: {
            scope: body.scope,
            type: body.type,
            dataId: body.dataId,
            isProcessed: false,
            hashId: body.hashId,
          },
        });
      } else {
        console.log(
          `Notification log skipped. custom_status = ${orderData?.custom_status}`,
        );
      }

      this.processNotification(body).catch((err) => {
        console.error('Error processing notification:', err.message);
      });

      return {
        statusCode: HttpStatus.CREATED,
        message: 'Notification log created successfully',
        response: notificationLog,
        isError: false,
      };
    } catch (error) {
      console.error('Error creating notification log:', error);
      throw new HttpException(
        {
          message: 'notification log creation failed',
          error: error.message,
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  async retryFailedNotifications(): Promise<void> {
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);

    const failedLogs = await this.prisma.notificationLogs.findMany({
      where: {
        isProcessed: false,
        createdAt: {
          gte: oneHourAgo,
        },
      },
    });

    this.logger.log(
      `Found ${failedLogs.length} failed notifications in last 1 hour.`,
    );

    for (const log of failedLogs) {
      try {
        await this.processNotification(log);

        this.logger.log(`Notification ${log.id} processed successfully.`);
      } catch (error) {
        this.logger.error(
          `Failed to send notification ${log.id}: ${error.message}`,
        );

        await this.prisma.notificationLogs.update({
          where: { id: log.id },
          data: {
            attemptedCount: { increment: 1 },
          },
        });
      }
    }
  }
}
