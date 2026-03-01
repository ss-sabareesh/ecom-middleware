import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class FlightScheduleService {
  constructor(private readonly prisma: PrismaService) {}

  async getScheduledFlights(queryParam: {
    date: string;
    origin?: string;
    destination?: string;
  }) {
    try {
      console.log('Fetching Flights for Date:---', queryParam.date);

      // ✅ Normalize date safely before passing into Prisma
      const decodedDate = decodeURIComponent(queryParam.date || '').trim();

      let normalizedDate = decodedDate;
      if (/^\d{2}[/-]\d{2}[/-]\d{4}$/.test(decodedDate)) {
        // Convert DD/MM/YYYY or DD-MM-YYYY → YYYY-MM-DD
        const [d, m, y] = decodedDate.split(/[/-]/);
        normalizedDate = `${y}-${m}-${d}`;
      }

      const scheduledDate = new Date(normalizedDate);
      console.log('Normalized Date:---', scheduledDate);

      const flightInformations =
        await await this.prisma.flightSchedule.findMany({
          where: {
            scheduled_date: scheduledDate,
            origin_iata_code: queryParam.origin
              ? { equals: queryParam.origin }
              : undefined,
            destination_iata_code: queryParam.destination
              ? { equals: queryParam.destination }
              : undefined,
          },
          take: 100,
        });

      return {
        count: flightInformations.length,
        data: flightInformations,
      };
    } catch (error) {
      console.error('Database Query Error:', error);
      throw new Error('Failed to fetch flight information.');
    }
  }
}
