import { Type } from 'class-transformer';
import { IsIn, IsInt, IsNumber, IsOptional, IsPositive, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateLotDto {
  @IsString()
  @MinLength(1)
  @MaxLength(20)
  block: string;

  @IsString()
  @MinLength(1)
  @MaxLength(20)
  number: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  areaM2: number;

  @Type(() => Number)
  @IsInt()
  @IsPositive()
  price: number;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  registration?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class UpdateLotDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(20) block?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(20) number?: string;
  @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @IsPositive() areaM2?: number;
  @IsOptional() @Type(() => Number) @IsInt() @IsPositive() price?: number;
  @IsOptional() @IsString() @MaxLength(60) registration?: string;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
}

export class ListLotsQuery {
  @IsOptional() @IsString() @MaxLength(20) block?: string;
  @IsOptional() @IsIn(['available', 'offered', 'separated', 'sold']) status?: 'available' | 'offered' | 'separated' | 'sold';
  @IsOptional() @IsString() @MaxLength(60) q?: string;
}
