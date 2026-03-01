import { IsString } from 'class-validator';

export class GetRedemptionDetailsDto {
  @IsString()
  transactionId: string;

  @IsString()
  cashPlusAviosToken: string;

  @IsString()
  memberProfileId: string;
}

export class RedeemCurrencyDto {
  @IsString()
  memberProfileId: string;

  @IsString()
  partnerReferenceId: string;

  @IsString()
  transactionId: string;

  @IsString()
  orderId:string
}

export class RefundCurrencyDto {
  @IsString()
  transactionId: string;

  @IsString()
  partnerReferenceId: string;

  @IsString()
  partnerRefundTransactionId: string;

  @IsString()
  currencyCode: string;

  @IsString()
  currencyValue: number;

  @IsString()
  clientId: string; 
}

export class ReleaseCurrencyDto {
  @IsString()
  transactionId: string;

  @IsString()
  partnerReferenceId: string;

  @IsString()
  clientId: string;
}