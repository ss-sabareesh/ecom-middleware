import { Module } from '@nestjs/common';
import { FlightScheduleService } from './flight-schedule.service';
import { FlightScheduleController } from './flight-schedule.controller';
import { PrismaService } from 'src/prisma/prisma.service';

@Module({
  controllers: [FlightScheduleController],
  providers: [FlightScheduleService, PrismaService],
})
export class FlightScheduleModule {}
