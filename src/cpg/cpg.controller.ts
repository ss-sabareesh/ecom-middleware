import { Body, Controller, Post, Query, Req, Res, UseGuards} from '@nestjs/common';
import { CpgService } from './cpg.service';
import { CpgRedirectDto } from './dto/cpgRedirect.dto';
import {
  ApiBody,
  ApiExcludeEndpoint,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { JwtGaurd } from '../auth/gaurd/jwt.gaurds';
import { ConfigService } from '@nestjs/config';
import { Response } from 'express';
import { BcOrderStatus } from 'src/bc-agent/bc-agent.module';
import { TransactionService } from 'src/avios/transaction/transaction.service';
import { ProcessOrderBodyDto, ProcessOrderParamDto } from './dto/process-order.dto';
import { BcPaymentStatus } from 'src/bc-agent/enum/bc-payment-status.enum';

@ApiTags('CPG Access endpoints')
@Controller('cpg')
export class CpgController {
  constructor(
    private readonly cpgService: CpgService,
    private readonly config: ConfigService,
    private readonly transactionService: TransactionService,
  ) {}

  @ApiExcludeEndpoint()
  @ApiOperation({ description: 'Get Redirect URL.' })
  @ApiBody({
    description: 'Bigcommerce order number',
    type: CpgRedirectDto,
    required: true, // This value is optional
  })
  @UseGuards(JwtGaurd)
  @Post('redirect-url')
  getRedirectUrl(@Req() request: JWTRequest, @Body() body: CpgRedirectDto) {
    return this.cpgService.getRedirectUrl(request.user?.customerType, body);
  }

  @Post('process-order')
  @ApiExcludeEndpoint()
  async processOrder(@Query() queryParam: ProcessOrderParamDto, @Body() bodyData: ProcessOrderBodyDto, @Res() res: Response){
    console.log('processOrder queryParam', JSON.stringify(queryParam));
    console.log('processOrder body', JSON.stringify(bodyData));

    const { locale = "en" } = queryParam;
    const {bcStatus, paymentStatus, code, customerType, paymentMethod} = await this.cpgService.processOrder(queryParam, bodyData);
    let homePageUrl = (customerType == 'pax') ? this.config.get('PAX_HOME_PAGE_URL') : this.config.get('DUKKAN_HOME_PAGE_URL');
    homePageUrl = `${homePageUrl}${locale}/`;

    if (paymentMethod.toLowerCase() === 'avios+cpg' && paymentStatus != BcPaymentStatus.PAID) {
      // const response = await this.transactionService.handleAviosRefund(queryParam.orderId);
      // return res.redirect(`${homePageUrl}payment-failure?orderId=${queryParam.orderId}&cpgError=${code}&shortCode=${response.shortCode}`);
    }

    if(bcStatus == BcOrderStatus.AWAITING_FULFILLMENT){
      return res.redirect(`${homePageUrl}order-confirmation?orderId=${queryParam.orderId}`);
    }

    return res.redirect(`${homePageUrl}payment-failure?orderId=${queryParam.orderId}&message=${code}`);
  }
}

export interface JWTRequest extends Request {
  user?: {
    customerType?: string;
  };
}
