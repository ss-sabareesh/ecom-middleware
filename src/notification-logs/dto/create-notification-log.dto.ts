import { IsNotEmpty, IsNumber, IsString } from 'class-validator';

export class CreateNotificationLogDto {
  @IsString()
  @IsNotEmpty()
  scope: string;

  @IsString()
  @IsNotEmpty()
  type: 'order' | 'cart' | 'review-rating'; // <-- Explicit union type

  @IsNumber()
  dataId: number | string;

  @IsString()
  @IsNotEmpty()
  hashId: string;
}
