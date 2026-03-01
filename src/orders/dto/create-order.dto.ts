import { Transform, Type } from "class-transformer";
import {
    IsEnum,
    IsNotEmpty,
    IsObject,
    IsString,
    ValidateIf,
    ValidateNested,
    Validate,
    ValidatorConstraint,
    ValidatorConstraintInterface,
    ValidationArguments,
    IsOptional,
    IsBoolean
} from "class-validator";
import moment from 'moment';

enum CustomerType{
    "staff" = "staff", 
    "pax" = "pax",
    "friends_family" = "friends_family"
}

enum DeliveryType{
    "landside" = "landside", 
    "airside" = "airside"
}

enum PickupType{
    "arrival" = "arrival", 
    "departure" = "departure",
    "office" = "office"
}

@ValidatorConstraint({ name: 'IsValidDateFormat', async: false })
export class IsValidDateFormat implements ValidatorConstraintInterface {
    validate(value: string) {
        console.log(`DATE: ${value}`)
        return moment(value, 'DD/MM/YYYY HH:mm:ss', true).isValid();
    }

    defaultMessage(args: ValidationArguments) {
        return `pickupDate must be a valid date in the format dd/MM/yyyy HH:mm:ss`;
    }
}

export class FlightDetailsDto {
    @IsNotEmpty()
    @IsString()
    date: string;

    @IsNotEmpty()
    @IsString()
    flightNumber: string;

    @IsNotEmpty()
    @IsString()
    carrierCode: string;

    @IsNotEmpty()
    @IsString()
    destinationAirport: string;

    @IsNotEmpty()
    @IsString()
    destination: string;

    @IsNotEmpty()
    @IsString()
    origin: string;
}

export class DeliveryDetailsDto {
  @IsNotEmpty()
  @Transform(({ value }) => value.toLowerCase())
  @IsEnum(PickupType)
  pickupType: PickupType;

  @IsNotEmpty()
  @Validate(IsValidDateFormat)
  pickupDate: string;

  @Transform(
    ({ value }) => {
      if (!moment(value, 'DD/MM/YYYY HH:mm:ss', true).isValid()) {
        throw new Error(`Invalid date format: ${value}`);
      }
      return moment(value, 'DD/MM/YYYY HH:mm:ss').toDate();
    },
    { toClassOnly: true },
  )
  transformedPickupDate: Date;

  @IsOptional()
  @ValidateIf((obj) => obj.pickupType !== 'office')
  @IsString()
  pickUpSlot?: string;

  @ValidateIf((DeliveryDetailsDto) => DeliveryDetailsDto.pickupType != 'office')
  @IsNotEmpty()
  deliveryLocationId: string;

  @IsNotEmpty()
  deliveryLocation: string;

  @ValidateIf((dto) => dto.pickupType !== 'office')
  @IsObject()
  @ValidateNested()
  @Type(() => FlightDetailsDto)
  flightDetails: FlightDetailsDto;
  @IsOptional()
  @IsString()
  deliveryMethod?: string;

  @IsOptional()
  @IsString()
  gate?: string;

  @IsOptional()
  @IsString()
  PUL?: string;

  @IsOptional()
  @IsString()
  wayFinder?: string;

  @IsOptional()
  @Transform(({ value }) => {
    if (typeof value === 'string') {
      return value.toLowerCase() === 'true';
    }
    return Boolean(value);
  })
  @IsBoolean()
  isExpressDelivery?: boolean;

  @IsOptional()
  @IsString()
  pickUpSlotValue?: string;
}

export enum Locale {
    AR = 'ar',
    EN = 'en',
}

export class OrderCommentsDto {
    @IsNotEmpty()
    @Transform(({ value }) => value.toLowerCase())
    @IsEnum(CustomerType)
    customerType: CustomerType;

    @IsNotEmpty()
    @Transform(({ value }) => value.toLowerCase())
    @IsEnum(DeliveryType)    
    deliveryType: DeliveryType;

    @IsObject()
    @ValidateNested()
    @Type(() => DeliveryDetailsDto)
    deliveryDetails: DeliveryDetailsDto;

    @IsOptional()
    @IsEnum(Locale)
    locale: string
}

export class CreateOrderDto {
    @IsNotEmpty()
    @IsString()
    cartId: string;

    @IsString()
    @IsNotEmpty()
    paymentType: string;

    @IsOptional()
    @Transform(({ value }) => (value !== undefined ? String(value) : undefined))
    @IsString()    
    aviosEarned: string;

    @IsOptional()
    @IsString()
    qPoints: string;

    @IsString()
    @IsOptional()
    privilegeClubNumber:string
    
    @IsObject()
    @IsNotEmpty()
    @ValidateNested()
    @Type(() => OrderCommentsDto)
    data: OrderCommentsDto;

    @IsOptional()
    @IsString()
    memberTID: string;

    @IsOptional()
    @IsString()
    partnerTID: string;

    @IsOptional()
    @IsString()
    avios: string;
}