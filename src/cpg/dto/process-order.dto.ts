import { Type } from "class-transformer";
import { IsNotEmpty, IsNumber, IsOptional, IsString } from "class-validator";

export class ProcessOrderParamDto {
    @IsNotEmpty()
    @IsNumber()
    @Type(() => Number)
    orderId!: number;

    @IsOptional()
    @IsString()
    errorMsg?: string;

    @IsOptional()
    @IsString()
    responseType?: string;

    @IsOptional()
    @IsString()
    locale?: string;    
}

export class ProcessOrderBodyDto {
    @IsOptional()
    @IsString()
    gatewayCorrelationId?: string;
}