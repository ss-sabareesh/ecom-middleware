import { Body, Controller, Logger, Param, Post, Req, Res, UseGuards } from '@nestjs/common';
import { OrdersService } from './orders.service';
import { JwtGaurd } from '../auth/gaurd/jwt.gaurds';
import { Request, Response } from 'express';
import { CreateOrderDto } from './dto/create-order.dto';
import { CancelOrderDto } from './dto/cancel-order.dto';
import { ApiExcludeEndpoint, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CreateOrderFeedbackDTO } from './dto/create-order-feedback.dto';
import { UserAccessTokenDto } from 'src/auth/dto/auth-token.dto';
import { WebhooksService } from 'src/webhooks/webhooks.service';

@ApiTags('Order\'s API')
@Controller('orders')
export class OrdersController {
    private readonly logger = new Logger(OrdersController.name);

    constructor(
        private readonly orderService:OrdersService,
        private readonly webhooksService: WebhooksService
    ){}

    @ApiOperation({description: "Create order API"})
    @Post('create')
    @UseGuards(JwtGaurd)
    async createOrder(@Req() req: UserAccessTokenDto, @Body() body: CreateOrderDto, @Res() res: Response){
        this.logger.debug('createOrder start')
        console.time('createOrder');
        const response = await this.orderService.createOrder(req, body);
        console.timeEnd('createOrder');
        this.logger.debug('createOrder end',JSON.stringify(response))
        return res.status(response.statusCode).send(response);
    }

    @ApiOperation({description: "Cancel order API"})
    @Post(':orderId/cancel')
    @UseGuards(JwtGaurd)    
    async cancelOrder(@Req() req: UserAccessTokenDto, @Body() body: CancelOrderDto, @Param('orderId') orderId:number, @Res() res: Response){
        const response = await this.orderService.cancelOrder(req, orderId, body);
        console.log("cancelOrder", response)
        return res.status(response.statusCode).send(response);
    }

    @Post('validate/dsd')
    @ApiExcludeEndpoint()
    async validateDsdBalance(@Body() {total, staffId}:{total:number, staffId: string}){
        const response = await this.orderService.validateDsdBalance(total, staffId);
        return response;
    }


    @ApiOperation({description: "Create Order Feedbacks API"})
    @Post('order-feedback/:orderId')
    @UseGuards(JwtGaurd)    
    async createOrderFeedback(@Body() body: CreateOrderFeedbackDTO, @Param('orderId') orderId:string, @Res() res: Response){
        const response = await this.orderService.createOrderFeedback(body, orderId);
        return res.status(response.statusCode).send(response);
    }
   
    @ApiOperation({description: "Fetch Orders delivered before 24 hours"})
    @Post('delivered')
    async getDeliveredOrders(@Res() res: Response){
        const response = await this.orderService.getDeliveredOrders();
        return res.status(response.statusCode).send(response);
    }

    @ApiOperation({description: "Get Status if order exist or not "})
    @Post('duplicated-order/:orderId')
    @UseGuards(JwtGaurd)    
    async checkDuplicatedOrder(@Param('orderId') orderId:string, @Res() res: Response){
        const response = await this.orderService.checkDuplicatedOrder(orderId);
        return res.status(response.statusCode).send(response);
    }

    @ApiOperation({description: "Trigger processOrderWebhook manually for testing"})
    @Post('test-webhook')
    async testOrderWebhook(@Body() payload: any, @Res() res: Response) {
        try {
            await this.webhooksService.processOrderWebhook(payload);
            return res.status(200).send({ message: 'Webhook processed and email sent (if applicable).' });
        } catch (error) {
            this.logger.error('Error processing test webhook', error);
            return res.status(500).send({ message: 'Error processing webhook', error: error?.message });
        }
    }

}