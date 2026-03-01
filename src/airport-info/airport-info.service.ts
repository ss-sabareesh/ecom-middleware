import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class AirportInfoService {
  constructor(private prisma: PrismaService) {}

  async searchAirports(query: { keyword?: string }) {
    try {
      const { keyword } = query;
      let airports;

      if (keyword && keyword.trim() !== '') {
        airports = await this.searchByKeyword(keyword);
      } else {
        airports = await this.getGroupedAirports();
      }

      return {
        count: airports.length,
        data: airports,
      };
    } catch (error) {
      console.error('Database Query Error:', error);
      throw new Error('Failed to fetch airport information.');
    }
  }

async searchByKeyword(keyword: string) {

  const airports = await this.prisma.airportInformations.findMany({
    where: {
      OR: [
        { airport_code: { contains: keyword } },
        { airport_name: { contains: keyword } },
        { city_name: { contains: keyword } },
        { country_name: { contains: keyword } },
        { country_code: { contains: keyword } },
      ],
    },
    distinct: ['airport_code'],
    take: 100,
  });

  // fetch DOH and append at the end if not already included
  const dohAirport = await this.prisma.airportInformations.findFirst({
    where: { airport_code: 'DOH' },
  });

  if (
    dohAirport &&
    !airports.some(a => (a.airport_code || '').toUpperCase() === 'DOH')
  ) {
    airports.push(dohAirport); 
  }

  return airports;
}


  private async getGroupedAirports() {
    const [dohAirport, airports] = await Promise.all([
      this.prisma.airportInformations.findFirst({
        where: { airport_code: 'DOH' },
      }),
      this.prisma.airportInformations.findMany({
        orderBy: { city_name: 'asc' },
        distinct: ['airport_code'], 
        take: 39,
      }),
    ]);

    const allAirports = dohAirport ? [...airports, dohAirport] : airports;

    return allAirports;
  }
}
