import { Module } from '@nestjs/common';
import { BcStoreController } from './bc-store.controller';
import { PrismaModule } from 'src/prisma/prisma.module';
import { BcStoreService } from './bc-store.service';
import { BcAgentModule } from 'src/bc-agent/bc-agent.module';

@Module({
  imports:[
    PrismaModule, 
    BcAgentModule
  ],
  controllers: [BcStoreController],
  providers: [BcStoreService],
})
export class BcStoreModule {}