import { Module } from '@nestjs/common';
import { UserPermissionsController } from './user-permission.controller';
import { UserPermissionsService } from './user-permission.service';


@Module({
  controllers: [UserPermissionsController],
  providers: [UserPermissionsService],
})
export class UserPermissionsModule {}
