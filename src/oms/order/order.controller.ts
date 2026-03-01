import { Body, Controller, Post, Param } from '@nestjs/common';
import { CancelOrderDto } from 'src/orders/dto/cancel-order.dto';
import { OrdersService } from 'src/orders/orders.service';
import { PrismaService } from 'src/prisma/prisma.service';

@Controller('oms-orders')
export class OmsOrderController {
  constructor(
    private prisma: PrismaService,
    private readonly orderService: OrdersService,
  ) { }

  @Post(':orderId/cancel')
  async omsCancelOrder(
    @Param('orderId') orderId: number,
    @Body() body: CancelOrderDto,
  ) {
    try {


      // get admin user details
      const bcUserDetails = await this.prisma.bcUsers.findFirst({ where: { user_id: Number(body.userId) } });

      if (!bcUserDetails) {
        return {
          status: 'error',
          message: 'Admin user not found',
        };
      }

      const updateBody = {
        ...body,
        requestType: 'oms_admin',
        adminName: bcUserDetails.user_name?.trim() || bcUserDetails.email?.trim(),
      };

      const response = await this.orderService.cancelOrder({}, orderId, updateBody);

      return {
        status: 'success',
        data: response,
      };
    } catch (error) {
      console.error('Error in OMS cancelling order:', error);
      return {
        status: 'error',
        message: 'Internal server error',
        error: error.message,
      };
    }
  }
}
