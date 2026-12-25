import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class CalendarQuery {
  @Matches(DATE) from!: string;
  @Matches(DATE) to!: string;
  @IsOptional() @IsUUID() practitionerId?: string;
  @IsOptional() @IsUUID() roomId?: string;
}

export class DayQuery {
  @Matches(DATE) date!: string;
}

export class SeriesQuery {
  @Matches(DATE) from!: string;
  @Matches(DATE) to!: string;
  @IsOptional() @IsUUID() practitionerId?: string;
}

export class SlotsQuery {
  @IsUUID() appointmentTypeId!: string;
  @Matches(DATE) from!: string;
  @Matches(DATE) to!: string;
  @IsOptional() @IsUUID() practitionerId?: string;
}

export class CreateAppointmentDto {
  @IsUUID() appointmentTypeId!: string;
  @IsUUID() practitionerId!: string;
  @IsUUID() patientId!: string;
  @IsDateString() start!: string;
  @IsIn(['phone', 'walk_in']) source!: 'phone' | 'walk_in';
  @IsOptional() @IsString() @MaxLength(500) orgNote?: string;
}

export class MoveAppointmentDto {
  @IsDateString() start!: string;
  @IsUUID() practitionerId!: string;
  @IsOptional() notify?: boolean;
}

export class CancelDto {
  @IsOptional() @IsString() @MaxLength(300) reason?: string;
}

export class StatusDto {
  @IsIn(['confirmed', 'no_show', 'done']) status!: 'confirmed' | 'no_show' | 'done';
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}

export class BulkMoveDto {
  @IsUUID() fromPractitionerId!: string;
  @Matches(DATE) date!: string;
  @IsOptional() @IsUUID() toPractitionerId?: string;
  @IsOptional() @Matches(DATE) toDate?: string;
}

export class SeriesDto {
  @IsUUID() appointmentTypeId!: string;
  @IsUUID() practitionerId!: string;
  @IsUUID() patientId!: string;
  @IsDateString() firstStart!: string;
  @Type(() => Number) @IsInt() @Min(2) @Max(20) count!: number;
  @Type(() => Number) @IsInt() @Min(1) @Max(90) intervalDays!: number;
  @IsString() @MaxLength(120) title!: string;
}

export class BlockDto {
  @IsOptional() @IsUUID() practitionerId?: string;
  @IsOptional() @IsUUID() roomId?: string;
  @IsDateString() startsAt!: string;
  @IsDateString() endsAt!: string;
  @IsString() @MaxLength(200) reason!: string;
}
