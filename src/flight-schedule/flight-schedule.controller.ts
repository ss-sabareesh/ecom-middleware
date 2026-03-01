import { Controller, Get, Query } from '@nestjs/common';
import { FlightScheduleService } from './flight-schedule.service';

@Controller('flight-schedule')
export class FlightScheduleController {
  constructor(private readonly flightScheduleService: FlightScheduleService) {}

  @Get('flights')
  async getFilteredFlights(
    @Query('date') date: string,
    @Query('origin') origin?: string,
    @Query('destination') destination?: string,
  ) {
    return await this.flightScheduleService.getScheduledFlights({
      date,
      origin,
      destination,
    });
  }
}
