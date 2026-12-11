import { IsBoolean, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class CreateUserDto {
  @IsString()
  @Matches(/^[a-z0-9._-]{3,32}$/, { message: 'username must be 3-32 chars: lowercase letters, digits, . _ -' })
  username: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName: string;

  @IsString()
  @MinLength(8, { message: 'password must be at least 8 characters' })
  @MaxLength(72)
  password: string;

  @IsIn(['admin', 'advisor'])
  role: 'admin' | 'advisor';
}

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName?: string;

  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password?: string;

  @IsOptional()
  @IsIn(['admin', 'advisor'])
  role?: 'admin' | 'advisor';

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
