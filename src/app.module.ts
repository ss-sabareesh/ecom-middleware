import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module';
import { PrismaModule } from './prisma/prisma.module';
import { ConfigModule } from '@nestjs/config';
import { BcAgentModule } from './bc-agent/bc-agent.module';
import { ScheduleModule } from '@nestjs/schedule';
import { CpgModule } from './cpg/cpg.module';
import { DsdModule } from './dsd/dsd.module';
import { HttpReqModule } from './http-req/http-req.module';
import { OrdersModule } from './orders/orders.module';
import { MemberDetailsModule } from './member-details/member-details.module';
import { InvoicePDFModule } from './invoice-pdf/invoice-pdf.module';
import { ContentStackAgentModule } from './content-stack-agent/content-stack-agent.module';
import { BlogXMLModule } from './blog-xml/blog-xml.module';
import { ServeStaticModule } from '@nestjs/serve-static';
import { join } from 'path';
import { ApiModule } from './api/api.module';
import { GenerateXMLModule } from './generate-xml/generate-xml.module';
import { UtilsModule } from './common/utils/utils.module';
import { CustomersModule } from './customers/customers.module';
import { CustomersService } from './customers/customers.service';
import { FlightScheduleModule } from './flight-schedule/flight-schedule.module'; 
import { AirportInfoModule } from './airport-info/airport-info.module';
import { BcStoreModule } from './bc-store/bc-store.module';
import { ReturnsRefundModule } from './returns-refund/returns-refund.module';
import { PaymentTransactionsModule } from './payment-transactions/payment-transactions.module';
import { WebhooksModule } from './webhooks/webhooks.module';
import { MailerModule } from './mailer/mailer.module';
import { AuditModule } from './audit/audit.module';
import { AviosModule } from './avios/avios.module';
import { SharedModule } from './shared/shared.module';
import { NotificationLogsModule } from './notification-logs/notification-logs.module';
import { UserPermissionsModule } from './oms/user-permission/user-permission.module';
import { OmsOrderModule } from './oms/order/order.module';

// CYBER SEC FIX: Bug 8402 //
@Module({
  imports: [
    ThrottlerModule.forRoot([
      {
        ttl: parseInt(process.env.ttl) ?? 60,   // time window in seconds
        limit: parseInt(process.env.reqLimit) ?? 20, // max requests per IP within the window
      },
    ]),
    ConfigModule.forRoot({isGlobal: true}),
    ScheduleModule.forRoot(),
    ServeStaticModule.forRoot({
      rootPath: join(__dirname, '..', 'assets'),
      serveRoot: '/assets/',
    }),  
    AuthModule,
    PrismaModule,
    BcAgentModule,
    CpgModule,
    DsdModule,
    HttpReqModule,
    OrdersModule,
    MemberDetailsModule,
    InvoicePDFModule,
    ContentStackAgentModule,
    BlogXMLModule,
    ApiModule,
    GenerateXMLModule,
    UtilsModule,
    CustomersModule,
    FlightScheduleModule,
    AirportInfoModule,
    BcStoreModule,
    ReturnsRefundModule,
    PaymentTransactionsModule,
    AuditModule,
    AviosModule,
    SharedModule,
    WebhooksModule,
    MailerModule,
    NotificationLogsModule,    
    AuditModule,
    UserPermissionsModule,
    OmsOrderModule
  ],
  providers: [CustomersService]
})

export class AppModule{} 