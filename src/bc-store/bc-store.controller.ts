import { Controller, Get, Post, Delete, Body, Param } from '@nestjs/common';
import { BcStoreService } from './bc-store.service';
import { BcStores, BcStoreUserDto } from './dto/bc-store.dto';
import { ApiExcludeController } from '@nestjs/swagger';

@Controller('bc-store')
@ApiExcludeController()
export class BcStoreController {
  constructor(private readonly storeService: BcStoreService) {}

  // Stores
  @Post("stores")
  async createStore(@Body() data: BcStores) {
    try {
      return await this.storeService.upsertStore(data);
    } catch (error) {
      return error;
    }
  }

  @Get("stores/:storeHash")
  async getStore(@Param("storeHash") storeHash: string) {
    try {
      return await this.storeService.getStoreByStoreHash(storeHash);
    } catch (error) {
      return error;
    }
  }

  @Delete("stores/:storeHash")
  async deleteStore(@Param("storeHash") storeHash: string) {
    try {
      return await this.storeService.deleteStore(storeHash);
    } catch (error) {
      return error;
    }
  }

  // bcStoreUsers
  @Post("store-users")
  async upsertBcStoreUser(@Body() data: BcStoreUserDto) {
    try {
      return await this.storeService.upsertBcStoreUser(data);
    } catch (error) {
      return error;
    }
  }

  @Post("store-users/fetch")
  async getBcStoreUser(@Body() data: BcStoreUserDto) {
    try {
      return await this.storeService.getBcStoreUser(data);
    } catch (error) {
      return error;
    }
  }

  @Delete("store-users")
  async deleteBcStoreUser(@Body() data: BcStoreUserDto) {
    try {
      return await this.storeService.deleteBcStoreUser(data);
    } catch (error) {
      return error;
    }
  }

  // bcUsers
  @Post("users")
  async upsertBcUsers(@Body() data) {
    try {
      return await this.storeService.upsertBcUsers(data);
    } catch (error) {
      return error;
    }
  }

  @Get("users/:userId")
  async getBcUser(@Param("userId") userId: number) {
    try {
      return await this.storeService.getBcUserById(userId);
    } catch (error) {
      return error;
    }
  }

  @Delete("users/:userId")
  async deleteBcUser(@Param("userId") userId: number) {
    try {
      return await this.storeService.deleteBcUser(userId);
    } catch (error) {
      return error;
    }
  }

  @Post("deliverOrder")
  async deliverOrder(@Body() data: any) {
    try {
      return await this.storeService.deliverOrder(data);
    } catch (error) {
      return error;
    }
  }

  @Get("timeline")
  async getTimeline(@Param("refrece_id") refreceId: any) {
    try {
      //return await this.storeService.getTimeline(refreceId);
    } catch (error) {
      return error;
    }
  }
}