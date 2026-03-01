import { IsNotEmpty, IsString, IsOptional } from "class-validator";

export class CancelOrderDto {
  @IsString()
  @IsNotEmpty()
  notes: string;

  @IsOptional()
  @IsString()
  adminName?: string;

  @IsOptional()
  @IsString()
  userId?: string;
  
  @IsOptional()
  @IsString()
  requestType?: string;
}
