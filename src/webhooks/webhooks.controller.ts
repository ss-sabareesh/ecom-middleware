import { Controller, Post, Req, Res, HttpStatus, UseGuards } from '@nestjs/common';
import { Request, Response } from 'express';
import { WebhooksService } from './webhooks.service';
import { JwtGaurd } from 'src/auth/gaurd/jwt.gaurds';

@Controller('webhook')
export class WebhooksController {
  constructor(private readonly webhookService: WebhooksService) {}

  @Post('order')
  async handleOrderWebhook(@Req() req: Request, @Res() res: Response) {
    const parsedBody = JSON.parse(req.body.toString('utf8'));
    await this.webhookService.processOrderWebhook(parsedBody);
    return res.status(HttpStatus.OK).send('Webhook verified and processed');
  }

  @Post('cart')
  async handleCartWebhook(@Req() req: Request, @Res() res: Response) {
    const parsedBody = JSON.parse(req.body.toString('utf8'));
    await this.webhookService.processCartWebhook(parsedBody);
    return res.status(HttpStatus.OK).send('Webhook verified and processed');
  }

  @Post('qdf/notification')
  @UseGuards(JwtGaurd)
  async triggerQdfWebhook(@Req() req: Request, @Res() res: Response) {
    const parsedBody = JSON.parse(req.body.toString('utf8'));
    await this.webhookService.triggerQdfWebhook(parsedBody);
    return res.status(HttpStatus.OK).send('Webhook verified and processed');
  }
}
