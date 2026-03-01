import { Module } from "@nestjs/common";
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PrismaModule } from "../prisma/prisma.module";
import { JwtModule } from "@nestjs/jwt";
import { JwtStartegy } from "./strategy/auth.strategy";
import { BcAgentModule } from "../bc-agent/bc-agent.module";
import { ApiKeyStrategy } from "./strategy/apiKey.strategy";
import { DsdModule } from "src/dsd/dsd.module";
import { MemberDetailsModule } from "src/member-details/member-details.module";
import { RefreshTokenStrategy } from "./strategy/refreshToken.strategy";
import { UtilsModule } from "../common/utils/utils.module";
import { CustomersModule } from "src/customers/customers.module";
import { PaxAuthService } from "./services/pax-auth.service";
import { StaffAuthService } from "./services/staff-auth.service";
import { AuthTokenService } from "./services/auth-token.service";

@Module({
    imports:[PrismaModule, JwtModule.register({}), BcAgentModule, DsdModule, MemberDetailsModule, UtilsModule, CustomersModule],
    controllers: [AuthController],
    providers: [AuthService, PaxAuthService, StaffAuthService, AuthTokenService, JwtStartegy, ApiKeyStrategy, RefreshTokenStrategy],
    exports: [AuthService]
})
export class AuthModule{}