import { ForbiddenException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '@prisma/client';
import { BcStores, BcStoreUserDto } from './dto/bc-store.dto';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library';
import { BcAgentService } from 'src/bc-agent/bc-agent.service';
import { BcOrderStatus } from 'src/bc-agent/bc-agent.module';

@Injectable()
export class BcStoreService {
  constructor(
    private prisma: PrismaService,
    private bcAgent: BcAgentService
  ) { }

  // Store CRUD
  async upsertStore(data: BcStores) {
    try {
      console.log("upsertStore", JSON.stringify(data))
      return this.prisma.bcStores.upsert({
        where: {
          store_hash: data.store_hash,  // Or you can use access_token if applicable
        },
        update: data,  // If the store_hash exists, it will update the record
        create: data,  // If it doesn't exist, it will create a new record
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002' || error.code === 'P2022') {
          throw new ForbiddenException('Credential Taken');
        } else {
          throw new HttpException(error, HttpStatus.UNPROCESSABLE_ENTITY);
        }
      }
    }
  }

  async getStoreByStoreHash(storeHash: string) {
    try {
      const store = await this.prisma.bcStores.findUnique({
        where: { store_hash: storeHash },
      });

      if (!store) {
        throw new Error(
          JSON.stringify({
            status: 404,
            message: "Store not found",
            store_hash: storeHash,
          })
        );
      }

      return store;
    } catch (error) {
      console.error("Error fetching store:", error);

      throw new Error(
        JSON.stringify({
          status: 500,
          message: "Failed to fetch store",
          error: error.message || error,
          store_hash: storeHash,
        })
      );
    }
  }

  async deleteStore(storeHash: string) {
    console.log("deleteStore", storeHash);

    // Check if the store exists
    const store = await this.prisma.bcStores.findUnique({
      where: { store_hash: storeHash },
    });

    if (!store) {
      throw new Error(`Store with hash "${storeHash}" not found.`);
    }

    try {
      return await this.prisma.bcStores.delete({ where: { store_hash: storeHash } });
    } catch (error) {
      if (error instanceof PrismaClientKnownRequestError) {
        if (error.code === "P2025") {
          throw new Error("Record to delete does not exist.");
        }
      }
      throw error;
    }
  }

  // bcStoreUsers CRUD
  async upsertBcStoreUser(data: BcStoreUserDto) {
    console.log("upsertBcStoreUser", data.user_id)

    return this.prisma.bcStoreUsers.upsert({
      where: {
        user_id_store_hash: {
          user_id: data.user_id,
          store_hash: data.store_hash, // Combine the unique fields as per the composite unique key
        },
      },
      update: data,
      create: data,
    });
  }

  async getBcStoreUser(data: BcStoreUserDto) {
    const storeUser = await this.prisma.bcStoreUsers.findUnique({
      where: {
        user_id_store_hash: {
          user_id: data.user_id,
          store_hash: data.store_hash,
        },
      },
    });

    if (!storeUser) {
      throw new Error(
        JSON.stringify({
          status: 404,
          message: "User not found in the store",
          data: data,
        })
      );
    }

    return storeUser;
  }

  async deleteBcStoreUser(data: BcStoreUserDto) {
    console.log("deleteBcStoreUser", data.user_id)
    // Check if the user-store relation exists before deletion
    const userStore = await this.prisma.bcStoreUsers.findUnique({
      where: {
        user_id_store_hash: {
          user_id: data.user_id,
          store_hash: data.store_hash
        }
      }
    });

    if (!userStore) {
      throw new Error(`User with ID "${data.user_id}" and store hash "${data.store_hash}" not found.`);
    }

    try {
      return await this.prisma.bcStoreUsers.delete({
        where: {
          user_id_store_hash: {
            user_id: data.user_id,
            store_hash: data.store_hash
          }
        }
      });
    } catch (error) {
      if (error instanceof PrismaClientKnownRequestError) {
        if (error.code === "P2025") {
          throw new Error("Record to delete does not exist.");
        }
      }
      throw error;
    }
  }

  // ****************************************** bcUsers CRUD
  async upsertBcUsers(data: any) {
    return this.prisma.bcUsers.upsert({
      where: {
        user_id: data.user_id
      },
      update: data,
      create: data,
    });
  }

  async getBcUserById(userId: number) {
    try {
      const user = await this.prisma.bcUsers.findUnique({ where: { user_id: userId } });

      if (!user) {
        throw new Error(
          JSON.stringify({
            status: 404,
            message: "User not found",
            user_id: userId,
          })
        );
      }

      return user;
    } catch (error) {
      console.error("Error fetching user:", error);

      throw new Error(
        JSON.stringify({
          status: 500,
          message: "Failed to fetch user",
          error: error.message || error,
          user_id: userId,
        })
      );
    }
  }

  async deleteBcUser(userId: number) {
    try {
      const user = await this.prisma.bcUsers.delete({ where: { user_id: userId } });

      return { success: true, message: "User deleted successfully", user };
    } catch (error) {
      console.error("Error deleting user:", error);

      if (error.code === "P2025") {
        // Prisma error code P2025: "Record not found"
        throw new Error(
          JSON.stringify({
            status: 404,
            message: "User not found, cannot delete",
            user_id: userId,
          })
        );
      }

      throw new Error(
        JSON.stringify({
          status: 500,
          message: "Failed to delete user",
          error: error.message || error,
          user_id: userId,
        })
      );
    }
  }
  
  async deliverOrder(data: any) {
    console.log(data)
    const { userId, orderId } = data;
    let response = null;
    let bcResponse = null;
    try {
      bcResponse = await this.bcAgent.updateOrder(parseInt(orderId), { status_id: BcOrderStatus.COMPLETED })

      if (bcResponse?.id) {
        console.log("bcResponse", bcResponse?.id);
        response = await this.prisma.userTimeline.create({
          data: {
            user_id: userId,
            reference_id: orderId,
            entity: 'deliverOrder',
            action: `Order status changed to ${bcResponse?.custom_status}`
          }
        });
        console.log("response", response);

      }
      // console.log(response)
      return {
        shortCode: bcResponse?.id ? "update_successful" : "update_failed",
        response,
        bcResponse
      }
    } catch (error) {
      console.log("deliverOrder", error);
      throw new HttpException({ shortCode: "update_failed", error }, HttpStatus.OK)
    }
  }
}
