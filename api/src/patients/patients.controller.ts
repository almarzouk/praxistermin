import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../common/auth/auth.types.js';
import { CurrentUser, Roles } from '../common/auth/decorators.js';
import * as d from './patients.dto.js';
import { PatientsService } from './patients.service.js';

@ApiTags('patients')
@Controller('patients')
export class PatientsController {
  constructor(private readonly svc: PatientsService) {}

  @Get() list(@CurrentUser() u: AuthUser, @Query() q: d.PatientQuery) { return this.svc.list(u, q); }
  @Roles('admin', 'mfa') @Get('duplicates') duplicates(@CurrentUser() u: AuthUser) { return this.svc.duplicates(u); }
  @Get(':id') get(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.get(u, id); }
  @Roles('admin', 'mfa') @Post() create(@CurrentUser() u: AuthUser, @Body() dto: d.PatientDto) { return this.svc.create(u, dto); }
  @Roles('admin', 'mfa') @Patch(':id') update(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: d.UpdatePatientDto) { return this.svc.update(u, id, dto); }
  @Roles('admin', 'mfa') @Post(':id/consents') @HttpCode(200) consent(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: d.ConsentChangeDto) { return this.svc.changeConsent(u, id, dto); }
  @Roles('admin', 'mfa') @Post(':id/notes') note(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: d.NoteDto) { return this.svc.addNote(u, id, dto); }
  @Roles('admin', 'mfa') @Post(':id/merge') @HttpCode(200) merge(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: d.MergeDto) { return this.svc.merge(u, id, dto); }
  @Roles('admin') @Get(':id/export') export(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.export(u, id); }
  @Roles('admin') @Post(':id/erase') @HttpCode(200) erase(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.erase(u, id); }
}
