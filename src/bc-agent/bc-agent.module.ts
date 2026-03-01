import { Module } from '@nestjs/common';
import { BcAgentService } from './bc-agent.service';
import { BcAgentController } from './bc-agent.controller';
import { JwtModule } from "@nestjs/jwt";
import { HttpReqModule } from '../http-req/http-req.module';
import { UtilsModule } from "../common/utils/utils.module";
import { PrismaModule } from 'src/prisma/prisma.module';
export * from './enum/bc-order-status.enum';
@Module({
    imports: [
        JwtModule.register({}),
        HttpReqModule,
        UtilsModule,
        PrismaModule
    ],
    providers: [BcAgentService],
    exports: [BcAgentService],
    controllers: [BcAgentController]
})

export class BcAgentModule{}
