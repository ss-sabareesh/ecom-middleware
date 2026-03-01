import { IsEmail,IsNotEmpty,IsString } from "class-validator";

export class ApiKeyDto {
    @IsEmail()
    @IsNotEmpty()
    @IsString()
    email: string;
}