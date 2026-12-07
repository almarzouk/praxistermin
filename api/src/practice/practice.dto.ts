import { PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsEmail, IsHexColor, IsIn, IsInt, IsOptional, IsString, IsUUID,
  Matches, Max, MaxLength, Min, MinLength, ValidateNested,
} from 'class-validator';

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export class UpdatePracticeDto {
  @IsOptional() @IsString() @MaxLength(120) name?: string;
  @IsOptional() @IsString() @MaxLength(120) specialty?: string;
  @IsOptional() @IsString() @MaxLength(120) street?: string;
  @IsOptional() @IsString() @Matches(/^\d{5}$/) zip?: string;
  @IsOptional() @IsString() @MaxLength(80) city?: string;
  @IsOptional() @IsString() @MaxLength(40) phone?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @Type(() => Number) @IsIn([5, 10, 15, 20, 30]) slotStepMinutes?: number;
  @IsOptional() @IsBoolean() bookingEnabled?: boolean;
}

export class LocationDto {
  @IsString() @MinLength(2) @MaxLength(120) name!: string;
  @IsString() @MaxLength(120) street!: string;
  @Matches(/^\d{5}$/) zip!: string;
  @IsString() @MaxLength(80) city!: string;
  @IsOptional() @IsString() @MaxLength(40) phone?: string;
}

export class PractitionerDto {
  @IsUUID() locationId!: string;
  @IsOptional() @IsString() @MaxLength(40) title?: string;
  @IsString() @MinLength(1) @MaxLength(80) firstName!: string;
  @IsString() @MinLength(1) @MaxLength(80) lastName!: string;
  @IsString() @MaxLength(120) specialty!: string;
  @IsOptional() @IsHexColor() color?: string;
  @IsOptional() @IsBoolean() acceptsOnline?: boolean;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
export class UpdatePractitionerDto extends PartialType(PractitionerDto) {}

export class RoomDto {
  @IsUUID() locationId!: string;
  @IsString() @MinLength(1) @MaxLength(80) name!: string;
  @IsIn(['behandlung', 'labor', 'eingriff', 'gespraech', 'diagnostik']) kind!: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
export class UpdateRoomDto extends PartialType(RoomDto) {}

export class DeviceDto {
  @IsUUID() locationId!: string;
  @IsString() @MinLength(1) @MaxLength(80) name!: string;
  @IsIn(['ekg', 'ultraschall', 'roentgen', 'lungenfunktion', 'labor']) kind!: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
export class UpdateDeviceDto extends PartialType(DeviceDto) {}

export class WorkingWindowDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(7) weekday!: number;
  @Matches(HHMM) startTime!: string;
  @Matches(HHMM) endTime!: string;
  @IsUUID() locationId!: string;
}

export class ReplaceWorkingHoursDto {
  @IsArray() @ArrayMaxSize(40) @ValidateNested({ each: true }) @Type(() => WorkingWindowDto) windows!: WorkingWindowDto[];
}

export class AbsenceDto {
  @IsUUID() practitionerId!: string;
  @IsDateString() startsAt!: string;
  @IsDateString() endsAt!: string;
  @IsIn(['urlaub', 'krank', 'fortbildung', 'sonstiges']) reason!: string;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}

export class AbsenceQuery {
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
  @IsOptional() @IsUUID() practitionerId?: string;
}

export class DisplayScreenDto {
  @IsUUID() locationId!: string;
  @IsString() @MinLength(2) @MaxLength(80) name!: string;
}

export class CreateUserDto {
  @IsEmail() @MaxLength(200) email!: string;
  @IsString() @MinLength(1) @MaxLength(80) firstName!: string;
  @IsString() @MinLength(1) @MaxLength(80) lastName!: string;
  @IsIn(['admin', 'mfa', 'arzt']) role!: 'admin' | 'mfa' | 'arzt';
  @IsOptional() @IsUUID() practitionerId?: string;
  @IsString() @MinLength(12) @MaxLength(200) password!: string;
}

export class UpdateMemberDto {
  @IsOptional() @IsIn(['admin', 'mfa', 'arzt']) role?: 'admin' | 'mfa' | 'arzt';
  @IsOptional() @IsUUID() practitionerId?: string | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
