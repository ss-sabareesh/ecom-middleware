import { Body, Controller, Get, Post, Put, Param, Res, HttpStatus } from '@nestjs/common';
import { Response } from 'express';
import { UserPermissionsService } from './user-permission.service';

@Controller('user-permission')
export class UserPermissionsController {
  constructor(private readonly omsPermissionsService: UserPermissionsService) { }

  @Get('/:userId')
  async getById(@Param('userId') userId: number, @Res() res: Response) {
    try {

      const defaultPermissions = [
        { permission_code: 'create_return', label: 'Create Return', is_active: false },
        { permission_code: 'qc_return', label: 'Qc Return', is_active: false },
        { permission_code: 'deliver_order', label: 'Deliver Order', is_active: false },
        { permission_code: 'cancel_order', label: 'Cancel Order', is_active: false },
      ];

      const userPermissions = await this.omsPermissionsService.getUserPermissions(userId);

      return res.status(HttpStatus.OK).json({
        status: 'success',
        data: userPermissions || {
          id: null,
          user_id: userId,
          user_name: null,
          email: null,
          is_admin: false,
          permissions: defaultPermissions,
        },
      });
    } catch (error) {
      console.error('Error fetching user permissions:', error);

      return res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
        status: 'error',
        message: 'Internal server error',
        error: error.message,
      });
    }
  }

  // Update permissions
  @Post('/:userId')
  async updatePermissions(
    @Param('userId') userId: number,
    @Body('permissions') permissions: { permission_code: string; is_active: boolean }[],
    @Body('userName') userName: string,
    @Body('email') email: string,

    @Res() res: Response
  ) {
    try {
      const result = await this.omsPermissionsService.updateUserPermissions(userId, permissions, userName, email);
      return res.status(HttpStatus.OK).json({
        status: 'success',
        ...result,
      });
    } catch (error) {
      console.error('Error updating user permissions:', error);
      return res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
        status: 'error',
        message: 'Internal server error',
        error: error.message,
      });
    }
  }

}
