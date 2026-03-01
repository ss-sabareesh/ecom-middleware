import { Controller, Get, Query } from '@nestjs/common';
import { AirportInfoService } from './airport-info.service';

@Controller('airport-info')
export class AirportInfoController {
    constructor(private readonly airportInfoService: AirportInfoService) {}

    @Get('search')
    async searchAirports(@Query('keyword') keyword?: string) {
        return await this.airportInfoService.searchAirports({ keyword });
    }
}
