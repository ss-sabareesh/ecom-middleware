import { Module } from '@nestjs/common';
import { UtilsController } from './utils.controller';
import { DateHelper } from './date.helpers';
import { AttributeHelpers } from './attribute.helpers';
import { CryptoHelpers } from './crypto.helpers';

@Module({
  controllers: [UtilsController],
  providers: [DateHelper, AttributeHelpers, CryptoHelpers],
  exports: [DateHelper, AttributeHelpers, CryptoHelpers]
})
export class UtilsModule {}
