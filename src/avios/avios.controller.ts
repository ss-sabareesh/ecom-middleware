import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
  UseGuards,
  Req,
  Query,
  Headers,
  Res,
  Logger,
} from '@nestjs/common';
import { AviosService } from './avios.service';
import { CashPlusAviosdto } from './dto/avios.dto';
import { JwtGaurd } from 'src/auth/gaurd/jwt.gaurds';
import { Response } from 'express';

@Controller('avios')
export class AviosController {
  private readonly logger = new Logger(AviosController .name)
  constructor(private readonly aviosService: AviosService) {}

  @Post('get-cashplusavios-token')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtGaurd)
  async createPayment(
    @Req() req: Request,
    @Body() CashPlusAviosdto: CashPlusAviosdto,
  ) {
    return this.aviosService.handshakeRequest(req, CashPlusAviosdto);
  }

  @Post('process-avios-order')
  async processAviosOrder(@Query() query: Record<string, any>, @Req() req: Request, @Res() res: Response) {
    this.logger.log(`process AVIOS order start #${query?.orderId}`);
    const result = await this.aviosService.processOrder(res, req, query);
    this.logger.log(`process AVIOS order result #${query?.orderId}`, result);
    if (result?.data?.redirectUrl !== undefined) {
      return res.redirect(result.data.redirectUrl);
    }

    return result;
  }
}
