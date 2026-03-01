import { Module } from '@nestjs/common';
import { OmsOrderController } from './order.controller';
import { OrdersModule } from 'src/orders/orders.module'; // <-- import the module

@Module({
  imports: [OrdersModule], 
  controllers: [OmsOrderController],
})
export class OmsOrderModule {}
