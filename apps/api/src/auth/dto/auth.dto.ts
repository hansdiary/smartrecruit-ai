import { Transform, Type } from 'class-transformer';
import {
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const normalizeEmail = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

/** Politique de mot de passe : 10 à 128 caractères, au moins une minuscule, une majuscule et un chiffre. */
export const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{10,128}$/;
const PASSWORD_MESSAGE =
  'Le mot de passe doit contenir 10 à 128 caractères, dont une minuscule, une majuscule et un chiffre';

class PersonDto {
  /** Prénom */
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  firstName: string;

  /** Nom */
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  lastName: string;

  /** Adresse email (normalisée en minuscules) */
  @Transform(normalizeEmail)
  @IsEmail({}, { message: 'Adresse email invalide' })
  @MaxLength(254)
  email: string;

  @IsString()
  @Matches(PASSWORD_REGEX, { message: PASSWORD_MESSAGE })
  password: string;
}

export class RegisterCompanyDto extends PersonDto {
  /** Nom de l'entreprise */
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  companyName: string;

  /** Secteur d'activité */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  industry?: string;
}

export class RegisterCandidateDto extends PersonDto {}

export class LoginDto {
  @Transform(normalizeEmail)
  @IsEmail({}, { message: 'Adresse email invalide' })
  email: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password: string;
}

export class EmailDto {
  @Transform(normalizeEmail)
  @IsEmail({}, { message: 'Adresse email invalide' })
  email: string;
}

export class TokenDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  token: string;
}

export class ResetPasswordDto extends TokenDto {
  @IsString()
  @Matches(PASSWORD_REGEX, { message: PASSWORD_MESSAGE })
  password: string;
}

export class ChangePasswordDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  currentPassword: string;

  @IsString()
  @Matches(PASSWORD_REGEX, { message: PASSWORD_MESSAGE })
  newPassword: string;
}

export class PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize = 20;
}
