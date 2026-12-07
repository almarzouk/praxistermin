import { Body, Controller, Get, Header, HttpCode, Param, Post, Query, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Matches } from 'class-validator';
import type { Request } from 'express';
import { Public } from '../common/auth/decorators.js';
import * as d from './public.dto.js';
import { PublicService } from './public.service.js';

class RangeQuery {
  @Matches(/^\d{4}-\d{2}-\d{2}$/) from!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) to!: string;
}

const SLUG = ':slug';

/** No login. Rate limited, and answers never reveal whether someone is already a patient. */
@ApiTags('public')
@Public()
@Throttle({ default: { limit: 60, ttl: 60_000 } })
@Controller('public/practices')
export class PublicController {
  constructor(private readonly svc: PublicService) {}

  @Get() list() { return this.svc.listPractices(); }
  @Get(SLUG) info(@Param('slug') slug: string) { return this.svc.practiceInfo(slug); }
  @Get(`${SLUG}/slots`) slots(@Param('slug') slug: string, @Query() q: d.PublicSlotsQuery) { return this.svc.slots(slug, q); }

  @Throttle({ default: { limit: 8, ttl: 600_000 } })
  @Post(`${SLUG}/bookings`) @HttpCode(202)
  book(@Param('slug') slug: string, @Body() dto: d.PublicBookingDto, @Req() req: Request) { return this.svc.book(slug, dto, req.ip); }

  @Throttle({ default: { limit: 20, ttl: 600_000 } })
  @Post(`${SLUG}/bookings/confirm`) @HttpCode(200)
  confirm(@Param('slug') slug: string, @Body() dto: d.TokenDto) { return this.svc.confirm(slug, dto.token); }

  @Get(`${SLUG}/appointments/:token`) view(@Param('slug') slug: string, @Param('token') token: string) { return this.svc.view(slug, token); }
  @Post(`${SLUG}/appointments/:token/cancel`) @HttpCode(200) cancel(@Param('slug') slug: string, @Param('token') token: string, @Body() dto: d.CancelByPatientDto) { return this.svc.cancelByPatient(slug, token, dto.reason); }
  @Get(`${SLUG}/appointments/:token/slots`) rescheduleSlots(@Param('slug') slug: string, @Param('token') token: string, @Query() q: RangeQuery) { return this.svc.rescheduleSlots(slug, token, q.from, q.to); }
  @Post(`${SLUG}/appointments/:token/reschedule`) @HttpCode(200) reschedule(@Param('slug') slug: string, @Param('token') token: string, @Body() dto: d.RescheduleDto) { return this.svc.reschedule(slug, token, dto); }
  @Post(`${SLUG}/appointments/:token/consents`) @HttpCode(200) consent(@Param('slug') slug: string, @Param('token') token: string, @Body() dto: d.PublicConsentDto) { return this.svc.changeConsent(slug, token, dto); }
  @Throttle({ default: { limit: 10, ttl: 600_000 } })
  @Post(`${SLUG}/appointments/:token/check-in`) @HttpCode(200) checkIn(@Param('slug') slug: string, @Param('token') token: string, @Body() dto: d.SelfCheckInDto) { return this.svc.selfCheckIn(slug, token, dto.code); }

  @Get(`${SLUG}/appointments/:token/calendar.ics`)
  @Header('Content-Type', 'text/calendar; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="termin.ics"')
  ics(@Param('slug') slug: string, @Param('token') token: string) { return this.svc.ics(slug, token); }

  @Throttle({ default: { limit: 8, ttl: 600_000 } })
  @Post(`${SLUG}/waitlist`) @HttpCode(202) waitlist(@Param('slug') slug: string, @Body() dto: d.PublicWaitlistDto) { return this.svc.joinWaitlist(slug, dto); }
  @Get(`${SLUG}/waitlist-offers/:token`) offer(@Param('slug') slug: string, @Param('token') token: string) { return this.svc.viewOffer(slug, token); }
  @Post(`${SLUG}/waitlist-offers/:token/accept`) @HttpCode(200) accept(@Param('slug') slug: string, @Param('token') token: string) { return this.svc.acceptOffer(slug, token); }

  @Get(`${SLUG}/recall/:token`) recall(@Param('slug') slug: string, @Param('token') token: string) { return this.svc.viewRecall(slug, token); }
  @Get(`${SLUG}/recall/:token/slots`) recallSlots(@Param('slug') slug: string, @Param('token') token: string, @Query() q: RangeQuery) { return this.svc.recallSlots(slug, token, q.from, q.to); }
  @Post(`${SLUG}/recall/:token/book`) @HttpCode(200) recallBook(@Param('slug') slug: string, @Param('token') token: string, @Body() dto: d.RescheduleDto) { return this.svc.bookRecall(slug, token, dto); }
  @Post(`${SLUG}/recall/:token/opt-out`) @HttpCode(200) optOut(@Param('slug') slug: string, @Param('token') token: string) { return this.svc.optOutRecall(slug, token); }
}
