import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class UserPermissionsService {
  private readonly storeHash: string;

  constructor(private readonly prisma: PrismaService,
    config: ConfigService,

  ) {
    this.storeHash = config.get('BC_STORE_HASH');
  }

  // Get all permissions
  async getUserPermissions(userId: number) {
    // Fetch user with their permissions
    const user = await this.prisma.bcUsers.findFirst({
      where: { user_id: userId },
      include: {
        UserPermission: true,
      },
    });

    if (!user) return null;

    // Fetch all permissions (so we can attach code + label)
    const allPermissions = await this.prisma.omsPermission.findMany();

    // Fetch user store
    const userStore = await this.prisma.bcStoreUsers.findFirst({
      where: { user_id: userId },
    });

    // Build a map of user permissions with is_active values
    const userPermissionsMap = new Map(
      user.UserPermission.map((up) => [up.permissionId, up.is_active])
    );

    return {
      id: user.id,
      user_id: user.user_id,
      email: user.email,
      user_name: user.user_name,
      is_admin: userStore?.is_admin || false,
      permissions: allPermissions.map((perm) => ({
        permission_code: perm.permission_code,
        label: perm.label,
        is_active: userPermissionsMap.get(perm.id) ?? false
      })),
    };
  }



  async updateUserPermissions(
    userId: number,
    permissions: { permission_code: string; is_active: boolean }[],
    userName: string,
    email: string
  ) {
    //Check if user exists
    let user = await this.prisma.bcUsers.findFirst({
      where: { user_id: userId },
    });

    // If user not found, create a new one
    if (!user) {
      user = await this.prisma.bcUsers.create({
        data: {
          user_id: userId,
          email: email,
          user_name: userName || null,
        },
      });

      // Optionally, also create in bcStoreUsers (if required)
      await this.prisma.bcStoreUsers.upsert({
        where: {
          user_id_store_hash: {
            user_id: userId,
            store_hash: this.storeHash,
          },
        },
        update: {
          is_admin: false, // or update any other fields if needed
        },
        create: {
          user_id: userId,
          store_hash: this.storeHash,
          is_admin: false,
        },
      });
      
    }

    // Update user name if provided
    if (userName && user.user_name !== userName) {
      await this.prisma.bcUsers.update({
        where: { user_id: userId },
        data: { user_name: userName },
      });
    }

    // Fetch all permissions
    const allPermissions = await this.prisma.omsPermission.findMany();

    //Loop through payload and upsert user permissions
    const assigned: any[] = [];
    for (const req of permissions) {
      const matchingPermission = allPermissions.find(
        (p) => p.permission_code === req.permission_code
      );
      if (!matchingPermission) continue;

      const updated = await this.prisma.userPermission.upsert({
        where: {
          userId_permissionId: {
            userId,
            permissionId: matchingPermission.id,
          },
        },
        update: { is_active: req.is_active },
        create: {
          userId,
          permissionId: matchingPermission.id,
          is_active: req.is_active,
        },
      });

      assigned.push(updated);
    }

    return {
      message: "Permissions updated successfully",
      assigned,
    };
  }

}
