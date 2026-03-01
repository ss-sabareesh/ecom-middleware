import {
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  isNumber,
  IsString,
} from 'class-validator';

export class CashPlusAviosdto {
  @IsNotEmpty()
  @IsString()
  bookingCabin: string;

  @IsNotEmpty()
  @IsBoolean()
  loggedin: boolean;

  @IsNotEmpty()
  @IsString()
  saleCurrency: string;

  @IsNotEmpty()
  @IsString()
  totalSaleAmount: number;

  @IsNotEmpty()
  @IsNumber()
  orderId: number;

  @IsNotEmpty()
  @IsString()
  partnerReferenceId: string;
}