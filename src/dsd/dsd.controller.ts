import { Body, Controller, Get, Logger, Param, Post, Put, Req, UseGuards } from '@nestjs/common';
import { DsdService } from './dsd.service';
import { DsdDto } from './dto/dsd.dto';
import { Request } from 'express';
import { JwtGaurd } from '../auth/gaurd/jwt.gaurds';
import { ValidateStafffQuotaDto } from './dto/staff-quota.dto';
import { ApiExcludeEndpoint, ApiOperation, ApiTags } from '@nestjs/swagger';

@ApiTags('DSD and Staff Quota API\'s')
@Controller('staff')
export class DsdController {
    private readonly logger = new Logger(DsdController.name)
    constructor(private dsdService:DsdService){}

    @ApiOperation({description: "Get Staff balance"})
    @Get('balance/:staffId')
    @ApiExcludeEndpoint()
    getStaffBalance(@Param('staffId') staffId:string){
        return this.dsdService.getStaffBalance(staffId);
    }

    @ApiOperation({description: "Update Staff balance"})
    @Put('balance/')
    @ApiExcludeEndpoint()
    updateStaffBalance(@Req() req: Request, @Body() body: DsdDto){
        return this.dsdService.updateStaffBalance(req, body);
    }

    @ApiOperation({description: "Get Staff Quota"})
    @Get('quota/:staffId')
    getStaffQuota(@Param('staffId') staffId:string){
        return this.dsdService.getStaffQuota(staffId);
    }

    @ApiOperation({description: "Validate staff quota"})
    @Post('quota/validate/:staffId') 
    @UseGuards(JwtGaurd)
    validate(@Param('staffId') staffId:string, @Body() body:ValidateStafffQuotaDto){
        this.logger.log(`VALIDATE STAFF QUOTA START - ${staffId} - ${JSON.stringify(body)}`);        
        const response = this.dsdService.validateStaffQuotaByCart(staffId, body);
        this.logger.log(`VALIDATE STAFF QUOTA END response - ${JSON.stringify(response)}`);
        return response;

    }

    @ApiOperation({description: "Get staff's monthly quota"})
    @Get('quota/monthly/:staffId')
    @UseGuards(JwtGaurd)
    getStaffMonthlyQuota(@Param('staffId') staffId:string){
        return this.dsdService.getStaffMonthlyQuota(staffId);
    }
    
    @ApiOperation({description: "Update staff quota"})
    @Put('quota')
    @UseGuards(JwtGaurd)
    @ApiExcludeEndpoint()
    updateStaffQuota(@Param('staffId') staffId:string){
        return this.dsdService.updateStaffQuota(staffId);
    }
    
    @Get('date')
    @ApiExcludeEndpoint()
    getDate(){
        return this.dsdService.getDateFormat();
    }   
}
