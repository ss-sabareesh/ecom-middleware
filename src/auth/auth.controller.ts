import { Body, Controller, Get, HttpException, HttpStatus, Logger, Param, Post, Put, Query, Req, Res, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import { EmailDto, PaxAuthDto, StaffUpsertDto } from './dto/auth.dto';
import { ApiTags, ApiOperation, ApiExcludeEndpoint } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { ApiKeyDto } from './dto/api-key.dto';
import { JwtGaurd } from './gaurd/jwt.gaurds';
import { CustomersService } from 'src/customers/customers.service';
import { RefreshTokenGuard } from './gaurd/refreshToken.guard';
import { PaxAuthService } from './services/pax-auth.service';
import { StaffAuthService } from './services/staff-auth.service';
import { AuthTokenService } from './services/auth-token.service';
import { ReturnToken } from './interfaces/auth.interface';
import { UserAccessTokenDto, UserRefreshTokenDto } from './dto/auth-token.dto';
import { SecretGuard } from './gaurd/staticSecret.gaurds';
import { throwError } from 'rxjs';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
    
    private readonly logger = new Logger(AuthController.name)

    constructor(
        private readonly authService: AuthService,
        private readonly paxAuthService: PaxAuthService,
        private readonly staffAuthService: StaffAuthService,
        private readonly authTokenSerive: AuthTokenService,
        private readonly customerService:CustomersService,
    ){}

    /***************** PAX LOGIN FROM LOGIN FORM/POPUP *****************/
    @ApiExcludeEndpoint()
    @Post('pax/login')
    async paxSignIn(@Body() req : PaxAuthDto):Promise<ReturnToken> {
        try {
            return await this.paxAuthService.paxSignIn(req);
        } catch (error) {
            this.logger.warn(`Pax login failed for user: Reason: ${error.message}`);            
            throw new HttpException({message: 'Pax login failed', error}, HttpStatus.BAD_REQUEST)
        }        
    }
    
    /***************** STAFF UPSERT && REFRESH TOKEN UPDATE FOR THAT CUSTOMER ID *****************/
    @Post('staff/upsert')
    @UseGuards(JwtGaurd)
    // ** CYBER SEC FIX: Bug 8399 - Added DTO **//
    async staffUpsert(@Req() req: UserAccessTokenDto, @Body() body: StaffUpsertDto, @Res() res: Response) {        
        this.logger.log(`Auth Type - ${body.authType}`);
        this.logger.log(`REQ User - BC Customer ID - ${req.user.bcCustomerId} and Staff ID - ${body.user.staffId}`);
        this.logger.log(`Body User data- ${JSON.stringify(body.user)}`);
        if(body.authType == "AD"){
            const customerUpdate =await this.staffAuthService.staffSignIn(body.user, true); 
            await this.authTokenSerive.updateRefreshToken(req.user.bcCustomerId, body.token.refreshToken)
            return {
                customerUpdate
            }
        }else if(body.authType == "PeopleX"){
            const customerUpdate = await this.staffAuthService.peoplexUser(body.user, true);
            await this.authTokenSerive.updateRefreshToken(req.user.bcCustomerId, body.token.refreshToken)
            return {
                customerUpdate
            }
        }
    }

    // CYBER SEC FIX: Bug 8402 - Added Static key validation //
    // CYBER SEC FIX: Bug 8399 - Added Static key validation //
    /***************** GENERATE API FOR DOWNSTRAM SYSTEMS *****************/
    @ApiExcludeEndpoint()
    @ApiOperation({description: "Create a API Key to access the Get Order API in AX format"})
    @Post('generateKey')
    @UseGuards(SecretGuard)
    async generateKey(@Body() body: ApiKeyDto) {
        return this.authService.generateApiKey(body.email);
    }

    /***************** GENERATE REFRESH TOKEN *****************/
    @Post('refresh')
    @UseGuards(RefreshTokenGuard)
    async refreshTokens(@Req() req: UserRefreshTokenDto) {
        try {
            this.logger.log(`Refresh Token Start`);
            this.logger.log(`REQ User - ${JSON.stringify(req?.user?.bcCustomerId)}`);
            this.logger.log(`Refresh Token End`);
            return await this.authTokenSerive.refreshToken(req.user, true);            
        } catch (error) {
            this.logger.warn(`Invalid refresh token: Reason: ${error.message}`);
            this.logger.log(req?.user?.bcCustomerId);
            throw new HttpException({message: 'Invalid refresh token', error}, HttpStatus.OK)
        }
    }
}