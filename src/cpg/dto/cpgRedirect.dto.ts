import { IsNotEmpty,IsNumber, IsOptional } from "class-validator";
import { ApiProperty } from '@nestjs/swagger';


export class CpgRedirectDto {
    @IsNotEmpty()
    @IsNumber()
    @ApiProperty({
        example: 103,
        required: true        
    })        
    orderId: number;

    @IsOptional() // Marking the property as optional
    @ApiProperty({
        example: 456,
        required: false // Indicate in Swagger that this field is optional
    })
    uniqueId?:string;
}