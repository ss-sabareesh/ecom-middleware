import {
  Injectable,
  NestMiddleware,
  UnauthorizedException,
} from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { Webhook } from 'standardwebhooks';

@Injectable()
export class WebhookVerificationMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    try {
      const clientSecret = process.env.BC_CLIENT_SECRET!;
      const encodedSecret = Buffer.from(clientSecret).toString('base64');
      const wh = new Webhook(encodedSecret);

      wh.verify(req.body, req.headers as Record<string, string>);
      next();
    } catch (error) {
      console.error('❌ Webhook verification failed:', error.message);
      throw new UnauthorizedException('Invalid webhook signature');
    }
  }
}
