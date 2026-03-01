import { Injectable,OnModuleInit,Logger, INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient<Prisma.PrismaClientOptions, Prisma.LogLevel> implements OnModuleInit{
    private readonly logger = new Logger(PrismaService.name);

    constructor(config: ConfigService){
        super({
            datasources:{
                db:{
                    url: config.get('DATABASE_URL')
                }
            },
            //log:['query'], //['query', 'info', 'warn', 'error'],
        },);
    }

    async onModuleInit(){
        await this.$connect();
        this.$on('query', (e) => {
            console.log('Query: ' + e.query)
            console.log('Params: ' + e.params)
            console.log('Duration: ' + e.duration + 'ms')
          })        
    }

    async enableShutdownHooks(app: INestApplication) {
        this.$on('beforeExit', async () => {
          await this.$disconnect();
          await app.close();
        });
      }
}