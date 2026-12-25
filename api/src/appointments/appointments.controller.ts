import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../common/auth/auth.types.js';
import { CurrentUser, Roles } from '../common/auth/decorators.js';
import * as d from './appointments.dto.js';
import { AppointmentsService } from './appointments.service.js';

@ApiTags('appointments')
@Controller()
export class AppointmentsController {
  constructor(private readonly svc: AppointmentsService) {}

  @Get('dashboard') dashboard(@CurrentUser() u: AuthUser) { return this.svc.dashboard(u); }
  @Get('dashboard/day') dashboardDay(@CurrentUser() u: AuthUser, @Query() q: d.DayQuery) { return this.svc.dashboardDay(u, q.date); }
  @Get('dashboard/series') dashboardSeries(@CurrentUser() u: AuthUser, @Query() q: d.SeriesQuery) { return this.svc.dashboardSeries(u, q); }
  @Get('calendar') calendar(@CurrentUser() u: AuthUser, @Query() q: d.CalendarQuery) { return this.svc.calendar(u, q); }
  @Get('slots') slots(@CurrentUser() u: AuthUser, @Query() q: d.SlotsQuery) { return this.svc.slots(u, q); }
  @Get('appointments/:id') get(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.get(u, id); }
  @Roles('admin', 'mfa') @Post('appointments') create(@CurrentUser() u: AuthUser, @Body() dto: d.CreateAppointmentDto) { return this.svc.create(u, dto); }
  @Roles('admin', 'mfa') @Post('appointments/:id/move') @HttpCode(200) move(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: d.MoveAppointmentDto) { return this.svc.move(u, id, dto); }
  @Roles('admin', 'mfa') @Post('appointments/:id/cancel') @HttpCode(200) cancel(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: d.CancelDto) { return this.svc.cancel(u, id, dto); }
  @Post('appointments/:id/status') @HttpCode(200) status(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: d.StatusDto) { return this.svc.setStatus(u, id, dto); }
  @Roles('admin', 'mfa') @Post('appointments/bulk-move') @HttpCode(200) bulkMove(@CurrentUser() u: AuthUser, @Body() dto: d.BulkMoveDto) { return this.svc.bulkMove(u, dto); }
  @Roles('admin', 'mfa') @Post('appointment-series') series(@CurrentUser() u: AuthUser, @Body() dto: d.SeriesDto) { return this.svc.series(u, dto); }
  @Get('blocks') blocks(@CurrentUser() u: AuthUser, @Query() q: d.CalendarQuery) { return this.svc.listBlocks(u, q); }
  @Roles('admin', 'mfa') @Post('blocks') createBlock(@CurrentUser() u: AuthUser, @Body() dto: d.BlockDto) { return this.svc.createBlock(u, dto); }
  @Roles('admin', 'mfa') @Delete('blocks/:id') @HttpCode(204) deleteBlock(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.deleteBlock(u, id); }
}
