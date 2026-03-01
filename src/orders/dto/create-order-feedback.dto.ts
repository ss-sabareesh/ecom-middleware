import { IsNotEmpty, IsString, IsDate, IsNumber, Max, IsOptional } from 'class-validator';

export class CreateOrderFeedbackDTO {
  @IsNumber()
  @IsNotEmpty()
  @Max(5, { message: 'Rating cannot be more than 5' })
  rating: number;

  @IsString()
  @IsOptional()
  feedback: string;

  @IsString()
  @IsNotEmpty()
  customerId: string;

  @IsDate()
  createdAt: Date = new Date();
}


