import { Controller, Get, Query } from '@nestjs/common';
import { AuditService } from './audit.service';
import { ApiExcludeController } from '@nestjs/swagger';

@Controller('audit')
@ApiExcludeController()
export class AuditController {
    constructor(private readonly auditService: AuditService) {}

    @Get('transactions')
    async getTransactions(@Query() query: any) {
        return this.auditService.getPaymentTransactions(query);
    }

    @Get('logs')
    async getApiLogs(@Query() query: any) {
        return this.auditService.getApiLogs(query);
    }
}
