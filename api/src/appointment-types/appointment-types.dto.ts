import { PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsHexColor, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

export const CATEGORIES = ['akut', 'vorsorge', 'kontrolle', 'impfung', 'erstgespraech', 'eingriff', 'sprechstunde'] as const;

export class AppointmentTypeDto {
  @Matches(/^[A-Z0-9_-]{2,16}$/) code!: string;
  @IsString() @MinLength(2) @MaxLength(80) name!: string;
  @IsString() @MinLength(2) @MaxLength(80) nameEn!: string;
  @IsOptional() @IsString() @MaxLength(400) description?: string;
  @IsIn(CATEGORIES) category!: string;
  @Type(() => Number) @IsInt() @Min(5) @Max(240) durationMinutes!: number;
  @IsOptional() @IsHexColor() color?: string;
  @IsOptional() @IsString() @MaxLength(30) roomKind?: string | null;
  @IsOptional() @IsString() @MaxLength(30) deviceKind?: string | null;
  @IsOptional() @IsArray() @IsIn(['gkv', 'pkv', 'selbst'], { each: true }) insuranceTypes?: string[];
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(60) recallMonths?: number | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
export class UpdateAppointmentTypeDto extends PartialType(AppointmentTypeDto) {}

export class BookingRuleDto {
  @IsBoolean() onlineBookable!: boolean;
  @IsBoolean() allowNewPatients!: boolean;
  @IsBoolean() allowExistingPatients!: boolean;
  @Type(() => Number) @IsInt() @Min(0) @Max(20160) minLeadMinutes!: number;
  @Type(() => Number) @IsInt() @Min(1) @Max(365) maxDaysAhead!: number;
  @Type(() => Number) @IsInt() @Min(0) @Max(168) cancelDeadlineHours!: number;
  @Type(() => Number) @IsInt() @Min(0) @Max(60) bufferMinutes!: number;
}

export class QuotaDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(7) weekday?: number | null;
  @Type(() => Number) @IsInt() @Min(0) @Max(200) maxPerDay!: number;
}

export class AssignPractitionersDto {
  @IsArray() @ArrayMaxSize(50) @IsUUID('4', { each: true }) practitionerIds!: string[];
}
