import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';
import type { AuthUser } from '../common/auth/auth.types.js';
import { CurrentUser, Roles } from '../common/auth/decorators.js';
import { PageQuery } from '../common/http/pagination.js';
import { notFound } from '../common/http/problem.js';
import { PrivacyService, RETENTION_ENTITIES } from './privacy.service.js';

class AuditQuery extends PageQuery {
  @IsOptional() @IsString() @MaxLength(60) action?: string;
  @IsOptional() @IsString() @MaxLength(60) entityType?: string;
}
class RetentionDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(3650) keepDays!: number;
  @IsIn(['anonymize', 'delete']) action!: 'anonymize' | 'delete';
}
class DataRequestDto {
  @IsUUID() patientId!: string;
  @IsIn(['export', 'erasure']) kind!: 'export' | 'erasure';
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}
class CloseDataRequestDto {
  @IsIn(['done', 'rejected']) status!: 'done' | 'rejected';
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}
class ConsentTextDto {
  @IsIn(['reminder', 'recall', 'privacy_notice']) purpose!: 'reminder' | 'recall' | 'privacy_notice';
  @IsOptional() @IsIn(['email', 'sms']) channel?: 'email' | 'sms';
  @IsString() @MinLength(20) @MaxLength(3000) body!: string;
  @IsString() @MinLength(20) @MaxLength(3000) bodyEn!: string;
}

@ApiTags('privacy')
@Roles('admin')
@Controller()
export class PrivacyController {
  constructor(private readonly svc: PrivacyService) {}

  @Get('audit-events') audit(@CurrentUser() u: AuthUser, @Query() q: AuditQuery) { return this.svc.auditEvents(u, q); }
  @Get('retention-rules') rules(@CurrentUser() u: AuthUser) { return this.svc.retentionRules(u); }
  @Put('retention-rules/:entity') putRule(@CurrentUser() u: AuthUser, @Param('entity') entity: string, @Body() dto: RetentionDto) {
    if (!(RETENTION_ENTITIES as readonly string[]).includes(entity)) throw notFound('retention_entity');
    return this.svc.putRetentionRule(u, entity, dto);
  }
  @Post('retention/run') @HttpCode(200) run(@CurrentUser() u: AuthUser) { return this.svc.runNow(u); }
  @Get('deletion-runs') runs(@CurrentUser() u: AuthUser) { return this.svc.deletionRuns(u); }
  @Get('data-requests') requests(@CurrentUser() u: AuthUser) { return this.svc.dataRequests(u); }
  @Post('data-requests') createRequest(@CurrentUser() u: AuthUser, @Body() dto: DataRequestDto) { return this.svc.createDataRequest(u, dto); }
  @Post('data-requests/:id/close') @HttpCode(200) close(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CloseDataRequestDto) { return this.svc.closeDataRequest(u, id, dto); }
  @Get('consent-texts') texts(@CurrentUser() u: AuthUser) { return this.svc.consentTexts(u); }
  @Post('consent-texts') newText(@CurrentUser() u: AuthUser, @Body() dto: ConsentTextDto) { return this.svc.newConsentVersion(u, dto); }
}
