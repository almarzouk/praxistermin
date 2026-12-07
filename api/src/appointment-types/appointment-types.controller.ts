import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../common/auth/auth.types.js';
import { CurrentUser, Roles } from '../common/auth/decorators.js';
import * as d from './appointment-types.dto.js';
import { AppointmentTypesService } from './appointment-types.service.js';

@ApiTags('appointment-types')
@Controller()
export class AppointmentTypesController {
  constructor(private readonly svc: AppointmentTypesService) {}

  @Get('appointment-types') list(@CurrentUser() u: AuthUser) { return this.svc.list(u); }
  @Get('appointment-types/:id') get(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.get(u, id); }
  @Roles('admin') @Post('appointment-types') create(@CurrentUser() u: AuthUser, @Body() dto: d.AppointmentTypeDto) { return this.svc.create(u, dto); }
  @Roles('admin') @Patch('appointment-types/:id') update(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: d.UpdateAppointmentTypeDto) { return this.svc.update(u, id, dto); }
  @Roles('admin') @Put('appointment-types/:id/booking-rule') rule(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: d.BookingRuleDto) { return this.svc.putRule(u, id, dto); }
  @Roles('admin') @Put('appointment-types/:id/practitioners') assign(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: d.AssignPractitionersDto) { return this.svc.assignPractitioners(u, id, dto); }
  @Roles('admin') @Post('appointment-types/:id/quotas') addQuota(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: d.QuotaDto) { return this.svc.addQuota(u, id, dto); }
  @Roles('admin') @Delete('daily-quotas/:id') @HttpCode(204) deleteQuota(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.deleteQuota(u, id); }
}
