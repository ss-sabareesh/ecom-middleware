import { IsNumber, IsString, IsBoolean, IsOptional, IsNotEmpty } from 'class-validator';

export class BcStoreUserDto {   
  @IsNumber()
  @IsNotEmpty()
  user_id: number;

  @IsString()
  @IsNotEmpty()
  store_hash: string; 

  @IsOptional() // Mark is_admin as optional
  @IsBoolean()
  is_admin?: boolean;
}

export class BcStores {   
    @IsString()
    @IsNotEmpty()
    store_hash: string;
  
    @IsString()
    @IsNotEmpty()
    access_token: string; 
  
    @IsOptional()
    @IsString()
    scope?: string;
  }
