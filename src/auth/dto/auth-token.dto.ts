import { Type } from "class-transformer";
import { IsBoolean, IsEmail, IsIn,IsNotEmpty,IsNumber,IsOptional,IsString, ValidateNested } from "class-validator";

class BaseTokenDto {
    @IsNotEmpty()
    @IsNumber()
    bcCustomerId!: number;

    @IsNotEmpty()
    @IsIn(["staff", "friends_family", "pax"])
    customerType!: "staff" | "friends_family" | "pax";

    @IsOptional()
    @IsString()
    sub!: string;

    @IsOptional()
    @IsString()
    src?: string;

    @IsOptional()
    @IsString()
    iss?: string;

    @IsOptional()
    @IsIn(["access", "refresh"])
    typ?: "access" | "refresh";

    @IsOptional()
    @IsNumber()
    iat!: number;

    @IsOptional()
    @IsNumber()
    exp!: number;
}

class AccessTokenDto extends BaseTokenDto {
    @IsNotEmpty()
    @IsEmail()
    email!: string;

    @IsNotEmpty()
    @IsString()
    qdfId!: string;

    @IsOptional()
    @IsString()
    firstName!: string;

    @IsOptional()
    @IsString()
    lastName!: string;

    @IsOptional()
    @IsBoolean()
    isConsented?: boolean;
}

class RefreshTokenDto extends BaseTokenDto {
    @IsNotEmpty()
    @IsString()
    refreshToken!: string;  // 🔹 fixed typo in name
}

export class UserAccessTokenDto {
  @ValidateNested()
  @Type(() => AccessTokenDto)
  user!: AccessTokenDto;
}

export class UserRefreshTokenDto {
  @ValidateNested()
  @Type(() => RefreshTokenDto)
  user!: RefreshTokenDto;
}