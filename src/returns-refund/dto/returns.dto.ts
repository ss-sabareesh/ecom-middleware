import { IsArray, IsInt, IsNotEmpty,IsNumber, IsOptional, isString, IsString, Min, ValidateNested } from "class-validator";
import { Transform, Type } from "class-transformer";
import { ReturnStatus } from "../enum/return-status.enum";


export class returnItemsDto {
    @IsNotEmpty()
    @IsString()     
    sku: string

    @IsNotEmpty()
    @IsNumber()
    productId: number
    
    @IsNotEmpty()
    @IsNumber()
    quantity: number

    @IsNotEmpty()
    @IsString()
    returnReason: string
}

export class CreateReturnDto {
    @IsNotEmpty()
    @IsNumber()
    orderId: number;

    @IsNotEmpty()
    @IsNumber()  
    userId: number;

    @IsNotEmpty()
    @IsString()  
    createdBy: string;

    @ValidateNested() @Type(() => returnItemsDto)
    items: returnItemsDto
}

export class RejectReturnDto {
  @IsNotEmpty()
  @IsNumber()
  statusId: number;

  @IsNotEmpty()
  @IsNumber()
  orderId: number;

  @IsNotEmpty()
  @IsString()
  @Transform(({ value }) =>
    value !== null && value !== undefined ? String(value) : value
  )
  qcBy: string;

  @IsOptional()
  @IsString()
  notes: string;
}

export class CreateReturnPrismaDto {
  return_id: string;
  order_id: number;
  customer_id: number;
  qdf_customer_id: string;
  customer_email: string;
  return_status_id?: number;
  order_total_amount: number;
  refund_amount: number;
  payment_method: string;
  order_mrn: string;
  user_type: string;
  created_by: string;
  currency_code: string;
  return_items: {
    create: {
      bc_order_id: number;
      bc_order_item_id: number;    
      bc_product_id: number;
      product_name: string;
      product_sku: string;
      ordered_quantity: number;
      return_quantity: number;
      discounted_unit_price: number;
      unit_price: number;
      item_total_amount: number;
      refund_amount: number;
      return_reason: string;
      //staff_notes: string;
    }[];
  };
}
  
export class CreateRefundDto {
  @IsNotEmpty()
  @IsNumber()
  returnId: number;

  @IsNotEmpty()
  @IsString()  
  qcBy: string;

  @IsNotEmpty()
  @IsNumber()
  orderId: number;

  @IsOptional()
  @IsString()
  notes: string;  

  // @IsNotEmpty()
  // @IsString()
  // paymentMethod: string;

  // @IsArray()
  // @ValidateNested({ each: true })
  // @Type(() => returnItemsDto)
  // items: returnItemsDto[];
}

// refund-summary.dto.ts
export class ProductRefundDto {
  productId: number;
  totalRefundQuantity: number
  totalRefund: number;
  orderItemId: number;
}

export class RefundSummaryDto {
  totalReturnRefund: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProductRefundDto)
  productRefunds: ProductRefundDto[];
}

export class GetOrderIdDto {
  @Type(() => Number)
  @IsInt({ message: 'orderId must be a valid integer' })
  @Min(1, { message: 'orderId must be greater than 0' })
  orderId: number;
}

export class GetReturnIdDto {
  @Type(() => Number)
  @IsInt({ message: 'returnId must be a valid integer' })
  @Min(1, { message: 'returnId must be greater than 0' })
  returnId: number;
}

export class GetReturnDto {
  @Type(() => Number)
  @IsInt({ message: 'returnId must be a valid integer' })
  @Min(1, { message: 'returnId must be greater than 0' })
  returnId: number;

  @Type(() => Number)
  @IsInt({ message: 'orderId must be a valid integer' })
  @Min(1, { message: 'orderId must be greater than 0' })
  orderId: number;  
}