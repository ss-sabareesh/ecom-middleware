import { IsNotEmpty,IsOptional,IsString } from "class-validator";

export class GetMemberDto {
    @IsNotEmpty()
    @IsString()
    code: string;

    @IsOptional()
    customerDob: string;

    @IsString()
    lastName:string

    @IsOptional()
    include: string
    // @IsString()
    // @IsNotEmpty()
    // lastName:string

    // @IsString()
    // @IsNotEmpty()
    // dob:string
}