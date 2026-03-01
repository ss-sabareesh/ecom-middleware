import { Controller, Get, Logger, UseGuards } from '@nestjs/common';
import { PaymentTransactionsService } from './payment-transactions.service';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
@Controller('payment-transactions')
export class PaymentTransactionsController {
    
    private readonly logger = new Logger(PaymentTransactionsController.name);
    
    constructor(
        private readonly transactionService:PaymentTransactionsService
    ){}
    
    @ApiTags('Payment Transaction')
    @ApiOperation({description: "Payment Transaction CRON API"})
    //@UseGuards(AuthGuard('api-key'))
    @Get('check')
    async transactionCheck(){
        this.logger.log(`transactionService CRON starts ${new Date().toISOString()}`);
        console.time('transactionService');
        const response = await this.transactionService.transactionCheck();
        console.timeEnd('transactionService');
        this.logger.log(`transactionService CRON ends ${new Date().toISOString()}`)
        return response;
    }
}