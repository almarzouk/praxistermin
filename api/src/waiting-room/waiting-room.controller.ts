import { Body, Controller, Get, HttpCode, MessageEvent, Param, ParseUUIDPipe, Post, Query, Sse } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { IsOptional, IsUUID } from 'class-validator';
import { map, Observable } from 'rxjs';
import type { AuthUser } from '../common/auth/auth.types.js';
import { CurrentUser, Public, Roles } from '../common/auth/decorators.js';
import { WaitingRoomService } from './waiting-room.service.js';

class CheckInDto {
  @IsUUID() appointmentId!: string;
}
class CallDto {
  @IsOptional() @IsUUID() roomId?: string;
}
class BoardQuery {
  @IsOptional() @IsUUID() locationId?: string;
}

@ApiTags('waiting-room')
@Controller()
export class WaitingRoomController {
  constructor(private readonly svc: WaitingRoomService) {}

  @Roles('admin', 'mfa') @Post('check-ins') checkIn(@CurrentUser() u: AuthUser, @Body() dto: CheckInDto) { return this.svc.checkInByStaff(u, dto.appointmentId); }
  @Get('queue') board(@CurrentUser() u: AuthUser, @Query() q: BoardQuery) { return this.svc.board(u, q.locationId); }
  @Post('queue/:id/call') @HttpCode(200) call(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CallDto) { return this.svc.call(u, id, dto.roomId); }
  @Post('queue/:id/start') @HttpCode(200) start(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.start(u, id); }
  @Post('queue/:id/finish') @HttpCode(200) finish(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.finish(u, id); }
  @Roles('admin', 'mfa') @Post('queue/:id/left') @HttpCode(200) left(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.left(u, id); }
  @Roles('arzt') @Post('queue/call-next') @HttpCode(200) next(@CurrentUser() u: AuthUser, @Body() dto: CallDto) { return this.svc.callNext(u, dto.roomId); }
  @Roles('admin', 'mfa') @Get('locations/:id/check-in-code') code(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.todaysCode(u, id); }

  @SkipThrottle()
  @Sse('queue/stream')
  stream(@CurrentUser() u: AuthUser): Observable<MessageEvent> {
    return this.svc.staffStream(u).pipe(map((m) => ({ type: m.type, data: m.data }) as MessageEvent));
  }

  @Public() @Get('public/display/:key') display(@Param('key') key: string) { return this.svc.display(key); }

  @Public()
  @SkipThrottle()
  @Sse('public/display/:key/stream')
  async displayStream(@Param('key') key: string): Promise<Observable<MessageEvent>> {
    return (await this.svc.displayStream(key)).pipe(map((m) => ({ type: m.type, data: m.data }) as MessageEvent));
  }
}
