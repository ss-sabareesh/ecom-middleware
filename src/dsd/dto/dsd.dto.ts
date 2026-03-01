import { IsNotEmpty,IsNumber } from "class-validator";
import { ApiProperty } from '@nestjs/swagger';


export class DsdDto {
    @IsNotEmpty()
    @IsNumber()
    @ApiProperty({
        example: 12345,
        required: true        
    })
    orderId: number;

    @IsNotEmpty()
    @IsNumber()
    @ApiProperty({
        example: 15230,
        required: true        
    })    
    staffId: number;
}