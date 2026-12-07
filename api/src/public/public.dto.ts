import { Type } from 'class-transformer';
import { Equals, IsBoolean, IsDateString, IsEmail, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength, ValidateNested } from 'class-validator';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class PublicSlotsQuery {
  @IsUUID() appointmentTypeId!: string;
  @Matches(DATE) from!: string;
  @Matches(DATE) to!: string;
  @IsOptional() @IsUUID() practitionerId?: string;
}

export class PatientInput {
  @IsString() @MinLength(1) @MaxLength(80) firstName!: string;
  @IsString() @MinLength(1) @MaxLength(80) lastName!: string;
  @Matches(DATE) birthDate!: string;
  @IsEmail() @MaxLength(200) email!: string;
  @IsOptional() @Matches(/^\+?[0-9 ()/-]{6,25}$/) mobile?: string;
  @IsIn(['gkv', 'pkv', 'selbst']) insuranceType!: 'gkv' | 'pkv' | 'selbst';
}

export class ConsentInput {
  @IsBoolean() reminderEmail!: boolean;
  @IsBoolean() reminderSms!: boolean;
  @IsBoolean() recallEmail!: boolean;
}

export class PublicBookingDto {
  @IsUUID() appointmentTypeId!: string;
  @IsUUID() practitionerId!: string;
  @IsDateString() start!: string;
  @IsBoolean() isNewPatient!: boolean;
  @ValidateNested() @Type(() => PatientInput) patient!: PatientInput;
  @ValidateNested() @Type(() => ConsentInput) consents!: ConsentInput;
  @Equals(true) privacyNoticeAccepted!: boolean;
  /** Honeypot: humans never fill it. */
  @IsOptional() @IsString() @MaxLength(0) website?: string;
}

export class TokenDto {
  @IsString() @MinLength(20) @MaxLength(100) token!: string;
}

export class RescheduleDto {
  @IsDateString() start!: string;
  @IsUUID() practitionerId!: string;
}

export class PublicConsentDto {
  @IsIn(['reminder', 'recall']) purpose!: 'reminder' | 'recall';
  @IsIn(['email', 'sms']) channel!: 'email' | 'sms';
  @IsBoolean() granted!: boolean;
}

export class PublicWaitlistDto {
  @IsUUID() appointmentTypeId!: string;
  @IsOptional() @IsUUID() practitionerId?: string;
  @Matches(DATE) earliestDate!: string;
  @Matches(DATE) latestDate!: string;
  @ValidateNested() @Type(() => PatientInput) patient!: PatientInput;
  @Equals(true) privacyNoticeAccepted!: boolean;
  @IsOptional() @IsString() @MaxLength(0) website?: string;
}

export class SelfCheckInDto {
  @Matches(/^[A-Z0-9]{6}$/) code!: string;
}

export class CancelByPatientDto {
  @IsOptional() @IsString() @MaxLength(300) reason?: string;
}
