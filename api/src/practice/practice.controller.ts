import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../common/auth/auth.types.js';
import { CurrentUser, Roles } from '../common/auth/decorators.js';
import * as d from './practice.dto.js';
import { PracticeService } from './practice.service.js';

@ApiTags('practice')
@Controller()
export class PracticeController {
  constructor(private readonly svc: PracticeService) {}

  @Get('practice') get(@CurrentUser() u: AuthUser) { return this.svc.getPractice(u); }
  @Roles('admin') @Patch('practice') update(@CurrentUser() u: AuthUser, @Body() dto: d.UpdatePracticeDto) { return this.svc.updatePractice(u, dto); }

  @Get('locations') locations(@CurrentUser() u: AuthUser) { return this.svc.listLocations(u); }
  @Roles('admin') @Post('locations') createLocation(@CurrentUser() u: AuthUser, @Body() dto: d.LocationDto) { return this.svc.createLocation(u, dto); }
  @Roles('admin') @Put('locations/:id') updateLocation(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: d.LocationDto) { return this.svc.updateLocation(u, id, dto); }

  @Get('practitioners') practitioners(@CurrentUser() u: AuthUser) { return this.svc.listPractitioners(u); }
  @Get('practitioners/:id') practitioner(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.getPractitioner(u, id); }
  @Roles('admin') @Post('practitioners') createPractitioner(@CurrentUser() u: AuthUser, @Body() dto: d.PractitionerDto) { return this.svc.createPractitioner(u, dto); }
  @Roles('admin') @Patch('practitioners/:id') updatePractitioner(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: d.UpdatePractitionerDto) { return this.svc.updatePractitioner(u, id, dto); }
  @Roles('admin') @Put('practitioners/:id/working-hours') workingHours(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: d.ReplaceWorkingHoursDto) { return this.svc.replaceWorkingHours(u, id, dto); }

  @Get('rooms') rooms(@CurrentUser() u: AuthUser) { return this.svc.listRooms(u); }
  @Roles('admin') @Post('rooms') createRoom(@CurrentUser() u: AuthUser, @Body() dto: d.RoomDto) { return this.svc.createRoom(u, dto); }
  @Roles('admin') @Patch('rooms/:id') updateRoom(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: d.UpdateRoomDto) { return this.svc.updateRoom(u, id, dto); }

  @Get('devices') devices(@CurrentUser() u: AuthUser) { return this.svc.listDevices(u); }
  @Roles('admin') @Post('devices') createDevice(@CurrentUser() u: AuthUser, @Body() dto: d.DeviceDto) { return this.svc.createDevice(u, dto); }
  @Roles('admin') @Patch('devices/:id') updateDevice(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: d.UpdateDeviceDto) { return this.svc.updateDevice(u, id, dto); }

  @Get('absences') absences(@CurrentUser() u: AuthUser, @Query() q: d.AbsenceQuery) { return this.svc.listAbsences(u, q); }
  @Roles('admin', 'mfa') @Post('absences') createAbsence(@CurrentUser() u: AuthUser, @Body() dto: d.AbsenceDto) { return this.svc.createAbsence(u, dto); }
  @Roles('admin', 'mfa') @Delete('absences/:id') @HttpCode(204) deleteAbsence(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.deleteAbsence(u, id); }

  @Get('holidays') holidays(@CurrentUser() u: AuthUser, @Query('year', ParseIntPipe) year: number) { return this.svc.holidays(u, year); }

  @Roles('admin') @Get('display-screens') screens(@CurrentUser() u: AuthUser) { return this.svc.listScreens(u); }
  @Roles('admin') @Post('display-screens') createScreen(@CurrentUser() u: AuthUser, @Body() dto: d.DisplayScreenDto) { return this.svc.createScreen(u, dto); }
  @Roles('admin') @Delete('display-screens/:id') @HttpCode(204) deleteScreen(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.deleteScreen(u, id); }

  @Roles('admin') @Get('users') users(@CurrentUser() u: AuthUser) { return this.svc.listMembers(u); }
  @Roles('admin') @Post('users') createUser(@CurrentUser() u: AuthUser, @Body() dto: d.CreateUserDto) { return this.svc.createMember(u, dto); }
  @Roles('admin') @Patch('users/:id') updateUser(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: d.UpdateMemberDto) { return this.svc.updateMember(u, id, dto); }
}
