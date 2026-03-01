import { Body, Controller, Get, HttpStatus, Param, Post, Query, Res, UseFilters } from '@nestjs/common';
import { ReturnsService } from './returns.service';
import { RefundService } from './refund.service';
import { Response } from 'express';
import { CreateRefundDto, CreateReturnDto, GetOrderIdDto, GetReturnDto, GetReturnIdDto, RejectReturnDto } from './dto/returns.dto';
import { GlobalExceptionFilter } from 'src/common/filters/http-exception.filter';
import { ApiExcludeController } from '@nestjs/swagger';
@UseFilters(GlobalExceptionFilter)
@Controller('returns')
@ApiExcludeController()
export class ReturnsRefundController {
    constructor(
        private readonly returnService: ReturnsService, 
        private readonly refundService: RefundService
    ) { }

    // 1. Define the /status route first, as it's a fixed endpoint with no parameters
    @Get('status')
    async getStatus() {
        // Log for debugging
        console.log('Inside getStatus method');
        return await this.returnService.getAllStatus();
    }

    // 2. Retrieve return data using the provided Bigcommerce OrderId
    @Get('order/:orderId')
    async getOrderData(@Param() params: GetOrderIdDto, @Res() res: Response) {
        const response = await this.returnService.getReturnOrderData(params.orderId);
        return res.status(response.statusCode).send(response.data);
    }

    // 3. Retrieve return data using both ReturnId and OrderId
    @Get(':returnId/order/:orderId')
    async getReturnData(@Param() params: GetReturnDto, @Res() res: Response) {
        const response = await this.returnService.getReturnOrderData(params.orderId, params.returnId);
        return res.status(response.statusCode).send(response);
    }
    
    // 5. Retrieve all return data with pagination
    @Get()
    async getAllReturns(@Query('page') page: string, @Query('limit') limit: string, @Query('orderId') orderId: string, @Res() res: Response) {
        const pageNumber = page ? parseInt(page) : 1;
        const pageLimit = limit ? parseInt(limit) : 0;
        const response = await this.returnService.getAllReturns(pageNumber, pageLimit, orderId);
        return res.status(response.statusCode).send(response.data);
    }

    // 6. Create the return data
    @Post()
    async createReturn(@Body() body: CreateReturnDto, @Res() res: Response) {
        const response = await this.returnService.createReturn(body);
        return res.status(response.statusCode).send(response);
    }

    // 7. Update status
    @Post(':returnId/status')
    async updateStatus(@Param() params: GetReturnIdDto, @Body() body: RejectReturnDto, @Res() res: Response) {
        const response = await this.returnService.updateStatus(params.returnId, body);
        return res.status(response.statusCode).send(response);
    }

    // 8. Initiate the refund for the created return
    @Post('initiateRefund')
    async initiateRefund(@Body() body: CreateRefundDto, @Res() res: Response) {
        const response = await this.refundService.refund(body);
        return res.status(HttpStatus.OK).send(response);
    }

    // 9. Add status to the table by default
    @Get('status/deploy')
    async addReturnStatusData() {
        return await this.returnService.addReturnStatusData();
    }    
}
