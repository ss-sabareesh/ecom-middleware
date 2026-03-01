import { Module } from '@nestjs/common';
import { AirportInfoService } from './airport-info.service';
import { AirportInfoController } from './airport-info.controller';
import { PrismaService } from '../prisma/prisma.service';

@Module({
  controllers: [AirportInfoController],
  providers: [AirportInfoService, PrismaService],
})
export class AirportInfoModule {}
