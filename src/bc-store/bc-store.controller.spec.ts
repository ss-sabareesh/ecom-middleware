import { Test, TestingModule } from '@nestjs/testing';
import { BcStoreController } from './bc-store.controller';

describe('BcStoreController', () => {
  let controller: BcStoreController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [BcStoreController],
    }).compile();

    controller = module.get<BcStoreController>(BcStoreController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});