import { PartialType } from '@nestjs/swagger';
import { IsBoolean, IsEmail, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';
import { PageQuery } from '../common/http/pagination.js';

export class PatientQuery extends PageQuery {}

export class PatientDto {
  @IsString() @MinLength(1) @MaxLength(80) firstName!: string;
  @IsString() @MinLength(1) @MaxLength(80) lastName!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) birthDate!: string;
  @IsIn(['gkv', 'pkv', 'selbst']) insuranceType!: 'gkv' | 'pkv' | 'selbst';
  @IsOptional() @IsEmail() @MaxLength(200) email?: string | null;
  @IsOptional() @Matches(/^\+?[0-9 ()/-]{6,25}$/) mobile?: string | null;
}
export class UpdatePatientDto extends PartialType(PatientDto) {}

export class ConsentChangeDto {
  @IsIn(['reminder', 'recall']) purpose!: 'reminder' | 'recall';
  @IsIn(['email', 'sms']) channel!: 'email' | 'sms';
  @IsBoolean() granted!: boolean;
}

export class NoteDto {
  @IsString() @MinLength(1) @MaxLength(1000) body!: string;
}

export class MergeDto {
  @IsUUID() duplicateId!: string;
}
