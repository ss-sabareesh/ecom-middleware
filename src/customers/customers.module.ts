import { Module } from '@nestjs/common';
import { CustomersService } from './customers.service';
import { BcAgentModule } from 'src/bc-agent/bc-agent.module';
import { PrismaModule } from 'src/prisma/prisma.module';
import { UtilsModule } from 'src/common/utils/utils.module';

@Module({
    imports: [BcAgentModule, PrismaModule, UtilsModule],
    providers: [CustomersService],
    exports: [CustomersService]
})
export class CustomersModule {}