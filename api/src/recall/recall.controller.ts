import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';
import type { AuthUser } from '../common/auth/auth.types.js';
import { CurrentUser, Roles } from '../common/auth/decorators.js';
import { RecallService } from './recall.service.js';

class CampaignDto {
  @IsString() @MinLength(3) @MaxLength(120) name!: string;
  @IsIn(['vorsorge', 'impfung', 'kontrolle']) category!: 'vorsorge' | 'impfung' | 'kontrolle';
  @IsUUID() appointmentTypeId!: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(60) monthsSinceLastVisit!: number;
  @IsIn(['email', 'sms']) channel!: 'email' | 'sms';
}

@ApiTags('recall')
@Roles('admin')
@Controller('recall-campaigns')
export class RecallController {
  constructor(private readonly svc: RecallService) {}

  @Get() list(@CurrentUser() u: AuthUser) { return this.svc.list(u); }
  @Get(':id') get(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.get(u, id); }
  @Post() create(@CurrentUser() u: AuthUser, @Body() dto: CampaignDto) { return this.svc.create(u, dto); }
  @Post(':id/send') @HttpCode(202) send(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.start(u, id); }
}
