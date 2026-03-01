import { Module } from '@nestjs/common';
import { PaymentTransactionsController } from './payment-transactions.controller';
import { PaymentTransactionsService } from './payment-transactions.service';
import { CpgModule } from 'src/cpg/cpg.module';
import { UtilsModule } from 'src/common/utils/utils.module';
import { BcAgentModule } from 'src/bc-agent/bc-agent.module';
import { OrdersModule } from 'src/orders/orders.module';
import { ReturnsRefundModule } from 'src/returns-refund/returns-refund.module';

@Module({
  imports: [CpgModule, BcAgentModule, UtilsModule, OrdersModule, ReturnsRefundModule],
  controllers: [PaymentTransactionsController],
  providers: [PaymentTransactionsService]
})
export class PaymentTransactionsModule {}