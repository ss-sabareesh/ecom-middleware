import { IsBoolean, IsNotEmpty, IsString } from "class-validator";
import { ApiProperty } from '@nestjs/swagger';


export class ValidateStafffQuotaDto {
    @IsNotEmpty()
    @IsString()
    @ApiProperty({
        example: 12345,
        required: true        
    })
    cartId: string;

    @IsNotEmpty()
    @IsBoolean()
    @ApiProperty({
        example: 15230,
        required: true        
    })    
    isTravelling: boolean;
}

export interface StaffQuotaInput{
    staffId: string,
    isTravelling: number,
    itemId: string, 
    qty: number, 
    totalAmount: number
}