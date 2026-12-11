import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class PaymentTermsDto {
  @IsIn(['none', 'percent', 'fixed'])
  discountType: 'none' | 'percent' | 'fixed' = 'none';

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  discountValue: number = 0;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  separationAmount: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100)
  initialPercent: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(120)
  initialInstallments: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(360)
  ordinaryInstallments: number;

  @IsDateString({ strict: true })
  startDate: string;
}

export class PreviewOfferDto extends PaymentTermsDto {
  @IsUUID()
  lotId: string;
}

export class CreateOfferDto extends PreviewOfferDto {
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  clientName: string;

  @IsString()
  @MinLength(3)
  @MaxLength(30)
  clientDocument: string;

  @IsOptional()
  @IsEmail()
  clientEmail?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  clientPhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class ListOffersQuery {
  @IsOptional() @IsUUID() lotId?: string;
  @IsOptional() @IsIn(['pending', 'accepted', 'abandoned']) status?: 'pending' | 'accepted' | 'abandoned';
  @IsOptional() @IsString() @MaxLength(60) q?: string;
}
