import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import type { AuthUser } from '../common/auth/auth.types.js';
import { CurrentUser, Roles } from '../common/auth/decorators.js';
import { PageQuery } from '../common/http/pagination.js';
import { NotificationsService } from './notifications.service.js';

class NotificationQuery extends PageQuery {
  @IsOptional() @IsIn(['queued', 'sent', 'skipped', 'failed']) status?: string;
  @IsOptional() @IsString() @MaxLength(40) kind?: string;
}
class TemplateDto {
  @IsString() @MinLength(3) @MaxLength(200) subject!: string;
  @IsString() @MinLength(10) @MaxLength(2000) body!: string;
}
class ReminderRuleDto {
  @IsIn(['email', 'sms']) channel!: 'email' | 'sms';
  @Type(() => Number) @IsInt() @Min(1) @Max(168) hoursBefore!: number;
}
class UpdateReminderRuleDto {
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(168) hoursBefore?: number;
}

@ApiTags('notifications')
@Controller()
export class NotificationsController {
  constructor(private readonly svc: NotificationsService) {}

  @Roles('admin', 'mfa') @Get('notifications') list(@CurrentUser() u: AuthUser, @Query() q: NotificationQuery) { return this.svc.list(u, q); }
  @Roles('admin', 'mfa') @Get('notifications/:id') get(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.get(u, id); }
  @Roles('admin') @Get('notification-templates') templates(@CurrentUser() u: AuthUser) { return this.svc.templates(u); }
  @Roles('admin') @Put('notification-templates/:id') updateTemplate(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: TemplateDto) { return this.svc.updateTemplate(u, id, dto); }
  @Roles('admin') @Get('reminder-rules') rules(@CurrentUser() u: AuthUser) { return this.svc.reminderRules(u); }
  @Roles('admin') @Post('reminder-rules') createRule(@CurrentUser() u: AuthUser, @Body() dto: ReminderRuleDto) { return this.svc.createReminderRule(u, dto); }
  @Roles('admin') @Patch('reminder-rules/:id') updateRule(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateReminderRuleDto) { return this.svc.updateReminderRule(u, id, dto); }
  @Roles('admin') @Delete('reminder-rules/:id') @HttpCode(204) deleteRule(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.deleteReminderRule(u, id); }
}
