import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { BcAgentService } from './bc-agent.service';
import { ApiExcludeEndpoint, ApiOperation, ApiTags } from '@nestjs/swagger';
import { GetOrderDto } from './dto/get-order.dto';
import { AuthGuard } from '@nestjs/passport';
@Controller('')
export class BcAgentController {
    constructor(
        private readonly bcAgentService: BcAgentService
    ){}

    @ApiExcludeEndpoint()
    @Get('bc-agent/store')
    async getStoreDetails(){
        return await this.bcAgentService.getStoreDetails();
    }

    @ApiExcludeEndpoint()
    @Get('bc-agent/customer')
    async getCustomer(){
        return await this.bcAgentService.getCustomer();
    }

    @ApiExcludeEndpoint()
    @Get('bc-agent/orders/:id')
    async getAnOrder(@Param('id') orderId: number){
        return await this.bcAgentService.getAnOrder(orderId);
    }
    
    @ApiExcludeEndpoint()
    @Get('bc-agent/orders')
    async getOrders(){
        return await this.bcAgentService.getOrders();
    }
    
    @ApiExcludeEndpoint()
    @Get('bc-agent/customer/jwt/:customerId')
    async generateJwtToken(@Param('customerId') customerId: number){
        return await this.bcAgentService.generateJwtToken(customerId);
    }

    @ApiTags('Order\'s API')
    @ApiOperation({description: "Get order API in AX Format"})
    @Get('orders/:orderId')
    @UseGuards(AuthGuard('api-key'))
    async getOrder(@Param() params: GetOrderDto){
        return await this.bcAgentService.getTransformedOrder(params.orderId);
    }
}