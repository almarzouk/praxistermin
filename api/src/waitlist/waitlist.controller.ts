import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsOptional, IsUUID, Matches } from 'class-validator';
import type { AuthUser } from '../common/auth/auth.types.js';
import { CurrentUser, Roles } from '../common/auth/decorators.js';
import { WaitlistService } from './waitlist.service.js';

class WaitlistDto {
  @IsUUID() patientId!: string;
  @IsUUID() appointmentTypeId!: string;
  @IsOptional() @IsUUID() practitionerId?: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) earliestDate!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) latestDate!: string;
}

@ApiTags('waitlist')
@Roles('admin', 'mfa')
@Controller('waitlist')
export class WaitlistController {
  constructor(private readonly svc: WaitlistService) {}

  @Get() list(@CurrentUser() u: AuthUser) { return this.svc.list(u); }
  @Post() add(@CurrentUser() u: AuthUser, @Body() dto: WaitlistDto) { return this.svc.add(u, dto); }
  @Delete(':id') @HttpCode(204) remove(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.remove(u, id); }
}
