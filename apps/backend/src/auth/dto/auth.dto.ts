import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const normalizeEmail = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

const PASSWORD_RULE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/;
const PASSWORD_MSG = 'Le mot de passe doit contenir au moins une minuscule, une majuscule et un chiffre';

export class EmailDto {
  @ApiProperty({ example: 'rh@acme.com' })
  @Transform(normalizeEmail)
  @IsEmail()
  @MaxLength(254)
  email!: string;
}

export class RegisterCompanyDto extends EmailDto {
  @ApiProperty({ example: 'Acme Corp' })
  @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(120)
  companyName!: string;

  @ApiProperty() @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(80)
  firstName!: string;

  @ApiProperty() @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(80)
  lastName!: string;

  @ApiProperty({ minLength: 10 })
  @IsString() @MinLength(10) @MaxLength(128) @Matches(PASSWORD_RULE, { message: PASSWORD_MSG })
  password!: string;
}

export class RegisterCandidateDto extends EmailDto {
  @ApiProperty() @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(80)
  firstName!: string;

  @ApiProperty() @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(80)
  lastName!: string;

  @ApiProperty({ minLength: 10 })
  @IsString() @MinLength(10) @MaxLength(128) @Matches(PASSWORD_RULE, { message: PASSWORD_MSG })
  password!: string;
}

export class LoginDto extends EmailDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(128)
  password!: string;
}

export class VerifyEmailDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(200)
  token!: string;
}

export class ResetPasswordDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(200)
  token!: string;

  @ApiProperty({ minLength: 10 })
  @IsString() @MinLength(10) @MaxLength(128) @Matches(PASSWORD_RULE, { message: PASSWORD_MSG })
  newPassword!: string;
}

/** Le refresh token est lu dans le cookie httpOnly ; le body reste possible (clients non-navigateur). */
export class RefreshDto {
  @ApiProperty({ required: false })
  @IsOptional() @IsString() @MaxLength(2000)
  refreshToken?: string;
}
