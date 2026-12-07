import { Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Matches } from 'class-validator';
import type { AuthUser } from '../common/auth/auth.types.js';
import { CurrentUser, Roles } from '../common/auth/decorators.js';
import { ReportsService } from './reports.service.js';

class RangeQuery {
  @Matches(/^\d{4}-\d{2}-\d{2}$/) from!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) to!: string;
}

@ApiTags('reports')
@Roles('admin')
@Controller('reports')
export class ReportsController {
  constructor(private readonly svc: ReportsService) {}

  @Get('overview') overview(@CurrentUser() u: AuthUser, @Query() q: RangeQuery) { return this.svc.overview(u, q); }
  @Get('no-shows') noShows(@CurrentUser() u: AuthUser, @Query() q: RangeQuery) { return this.svc.noShows(u, q); }
  @Get('utilization') utilization(@CurrentUser() u: AuthUser, @Query() q: RangeQuery) { return this.svc.utilization(u, q); }
  @Get('wait-times') waitTimes(@CurrentUser() u: AuthUser, @Query() q: RangeQuery) { return this.svc.waitTimes(u, q); }
  @Get('sources') sources(@CurrentUser() u: AuthUser, @Query() q: RangeQuery) { return this.svc.sources(u, q); }
  @Get('reminder-effect') reminders(@CurrentUser() u: AuthUser, @Query() q: RangeQuery) { return this.svc.reminderEffect(u, q); }
  @Post('refresh') @HttpCode(200) refresh(@CurrentUser() u: AuthUser, @Query() q: RangeQuery) { return this.svc.refreshNow(u, q); }
}
