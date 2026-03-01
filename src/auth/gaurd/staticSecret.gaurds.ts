import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';

@Injectable()
export class SecretGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const clientSecret = request.headers['x-api-secret'];
    const serverSecret = process.env.API_SECRET;

    if (!clientSecret || clientSecret !== serverSecret) {
      throw new UnauthorizedException('Invalid API secret');
    }
    return true;
  }
}
