import { Type } from "class-transformer";
import { IsEmail, IsEnum, IsNotEmpty, IsOptional, IsString, ValidateIf } from "class-validator";

enum CustomerType{
    "staff" = "staff", 
    "friends_family" = "friends_family"
}

export class PaxAuthDto{
    @IsNotEmpty()
    @IsString()
    code: string;
    
    @IsNotEmpty()
    @IsString()
    channel: string;
    
    @IsNotEmpty()
    @IsString()
    lang: string;
}

export class EmailDto {
    @IsEmail()
    @IsNotEmpty()
    @IsString()
    email: string;
}

class StaffUpsertInfo {
    @IsString()
    name: string;

    @IsString()
    staffId: string;

    @IsString()
    firstName: string;

    @IsString()
    lastName: string;

    @IsEmail()
    customerEmail: string;

    @IsOptional()
    @IsString()
    company?: string;

    @IsOptional()
    @IsString()
    phone?: string;

    @IsOptional()
    @IsString()
    title?: string;

    @IsOptional()
    @IsString()
    department?: string;

    @IsString()
    @IsEnum(CustomerType)  
    customerType: string;

    @ValidateIf((dto) => dto.customerType === 'friends_family')
    @IsOptional()
    @IsString()
    relatedStaffId?: string | null;
}

class RefreshTokenInput {
  @IsString()
  @IsNotEmpty()
  refreshToken: string;
}
export class StaffUpsertDto {
    @IsNotEmpty()
    @IsString()
    authType: string;

    @IsNotEmpty()
    @Type(() => StaffUpsertInfo)
    user: StaffUpsertInfo;

    @IsNotEmpty()
    @Type(() => RefreshTokenInput)    
    token: RefreshTokenInput
}