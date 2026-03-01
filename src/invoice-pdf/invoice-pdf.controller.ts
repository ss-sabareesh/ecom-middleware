import { Controller, Get, Param, ParseIntPipe, Req, Res, UseGuards } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { InvoicePDFService }  from "./invoice-pdf.service";
import { Response } from 'express';
import { JwtGaurd } from 'src/auth/gaurd/jwt.gaurds';
import { UserAccessTokenDto } from 'src/auth/dto/auth-token.dto';

@ApiExcludeController(true)
@Controller('download-invoice')
@UseGuards(JwtGaurd)
export class InvoicePDFController {

    constructor(
      private readonly invoicePDFService: InvoicePDFService
    ) {}

    @Get('/:orderId')
    async getInvoicePdfByOrderId(
      @Req() req: UserAccessTokenDto,
      @Param('orderId', ParseIntPipe) orderId: number, // ✅ Ensures number
      @Res() res: Response,
    ): Promise<void> {
      const {bcCustomerId} = req.user; // Extract user data if needed
      const pdf:any = await this.invoicePDFService.generatePDF(bcCustomerId, orderId);

      if(pdf?.message){
        res.status(pdf.statusCode).send(pdf);
        return
      }

      res.set({
        // pdf
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename=Order${orderId}_Invoice.pdf`,
        'Content-Length': pdf.length,
  
        // prevent cache
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        'Pragma': 'no-cache',
        'Expires': 0,
      });

      res.end(pdf);
    }

}