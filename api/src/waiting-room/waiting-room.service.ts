import { Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import { createHmac } from 'node:crypto';
import { DateTime } from 'luxon';
import { Observable } from 'rxjs';
import { AuditService } from '../common/audit.service.js';
import type { AuthUser } from '../common/auth/auth.types.js';
import { EventBus } from '../common/event-bus.js';
import { notFound, unprocessable } from '../common/http/problem.js';
import { env } from '../config/env.js';
import { DbService, Tx } from '../database/db.service.js';
import * as s from '../database/schema.js';
import { Appointment, BookingService } from '../appointments/booking.service.js';
import { berlinDate, dayBounds, PRACTICE_TZ } from '../scheduling/slot-engine.js';

export interface SseMessage {
  data: unknown;
  type?: string;
}

/** Daily code shown as QR code at reception. Without it a patient cannot check in from home. */
export function checkInCode(locationId: string, date = berlinDate()) {
  return createHmac('sha256', env().jwtSecret).update(`${locationId}:${date}`).digest('base64url').replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase();
}

@Injectable()
export class WaitingRoomService {
  constructor(
    private readonly dbs: DbService,
    private readonly booking: BookingService,
    private readonly bus: EventBus,
    private readonly audit: AuditService,
  ) {}

  /** Shared by reception check-in and QR self check-in. */
  async checkIn(tx: Tx, a: Appointment, method: 'reception' | 'qr', byUserId: string | null) {
    if (berlinDate(a.startsAt) !== berlinDate()) throw unprocessable('not_today', 'Check-in ist nur am Tag des Termins möglich.');
    if (a.status !== 'confirmed') throw unprocessable('not_checkin_able', 'Dieser Termin kann nicht eingecheckt werden.');
    const date = berlinDate();
    const [counter] = await tx
      .insert(s.callNumbers)
      .values({ practiceId: a.practiceId, locationId: a.locationId, serviceDate: date, lastNumber: 1 })
      .onConflictDoUpdate({ target: [s.callNumbers.locationId, s.callNumbers.serviceDate], set: { lastNumber: sql`${s.callNumbers.lastNumber} + 1` } })
      .returning();
    await tx.insert(s.checkIns).values({ practiceId: a.practiceId, appointmentId: a.id, method, byUserId });
    const [q] = await tx
      .insert(s.queueEntries)
      .values({ practiceId: a.practiceId, locationId: a.locationId, appointmentId: a.id, serviceDate: date, callNumber: counter.lastNumber })
      .returning();
    await this.booking.transition(tx, a, 'arrived', byUserId, method === 'qr' ? 'QR-Check-in' : undefined);
    return q;
  }

  private emit(practiceId: string, locationId: string) {
    this.bus.emit({ practiceId, locationId, type: 'queue.changed' });
  }

  async checkInByStaff(u: AuthUser, appointmentId: string) {
    const q = await this.dbs.tenant(u.pid, async (tx) => {
      const [a] = await tx.select().from(s.appointments).where(eq(s.appointments.id, appointmentId));
      if (!a) throw notFound('appointment');
      const q = await this.checkIn(tx, a, 'reception', u.sub);
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'appointment.checked_in', entityType: 'appointment', entityId: a.id });
      return q;
    });
    this.emit(u.pid, q.locationId);
    return q;
  }

  /** Today's board: everyone expected or present, with waiting minutes. */
  board(u: AuthUser, locationId?: string) {
    const day = dayBounds(berlinDate());
    return this.dbs.tenant(u.pid, async (tx) => {
      const rows = await tx
        .select({
          appointmentId: s.appointments.id, startsAt: s.appointments.startsAt, endsAt: s.appointments.endsAt, status: s.appointments.status,
          practitionerId: s.appointments.practitionerId, locationId: s.appointments.locationId,
          practitionerName: sql<string>`trim(${s.practitioners.title} || ' ' || ${s.practitioners.lastName})`,
          typeName: s.appointmentTypes.name, typeColor: s.appointmentTypes.color,
          patientName: sql<string>`coalesce(${s.patients.lastName} || ', ' || ${s.patients.firstName}, '—')`,
          queueId: s.queueEntries.id, callNumber: s.queueEntries.callNumber, queueStatus: s.queueEntries.status, arrivedAt: s.queueEntries.arrivedAt,
          calledAt: s.queueEntries.calledAt, startedAt: s.queueEntries.startedAt, finishedAt: s.queueEntries.finishedAt, roomId: s.queueEntries.roomId,
          roomName: s.rooms.name,
        })
        .from(s.appointments)
        .innerJoin(s.practitioners, eq(s.practitioners.id, s.appointments.practitionerId))
        .innerJoin(s.appointmentTypes, eq(s.appointmentTypes.id, s.appointments.appointmentTypeId))
        .leftJoin(s.patients, eq(s.patients.id, s.appointments.patientId))
        .leftJoin(s.queueEntries, eq(s.queueEntries.appointmentId, s.appointments.id))
        .leftJoin(s.rooms, eq(s.rooms.id, s.queueEntries.roomId))
        .where(and(
          gte(s.appointments.startsAt, day.start), lt(s.appointments.startsAt, day.end),
          inArray(s.appointments.status, ['confirmed', 'arrived', 'in_room', 'done', 'no_show']),
          locationId ? eq(s.appointments.locationId, locationId) : undefined,
          u.role === 'arzt' ? eq(s.appointments.practitionerId, u.prid ?? '') : undefined,
        ))
        .orderBy(asc(s.appointments.startsAt));
      const now = Date.now();
      const items = rows.map((r) => {
        const until = r.calledAt ?? (r.queueStatus === 'waiting' ? null : r.startedAt);
        const waitMinutes = r.arrivedAt ? Math.round(((until ? until.getTime() : now) - r.arrivedAt.getTime()) / 60000) : null;
        return { ...r, waitMinutes };
      });
      const waiting = items.filter((i) => i.queueStatus === 'waiting');
      const finished = items.filter((i) => i.waitMinutes !== null && i.queueStatus !== 'waiting');
      return {
        date: berlinDate(),
        items,
        stats: {
          expected: items.filter((i) => i.status === 'confirmed').length,
          waiting: waiting.length,
          inRoom: items.filter((i) => i.queueStatus === 'called' || i.queueStatus === 'in_room').length,
          done: items.filter((i) => i.status === 'done').length,
          noShow: items.filter((i) => i.status === 'no_show').length,
          avgWaitMinutes: finished.length ? Math.round(finished.reduce((a, b) => a + (b.waitMinutes ?? 0), 0) / finished.length) : null,
          longestWaitMinutes: waiting.reduce((m, w) => Math.max(m, w.waitMinutes ?? 0), 0),
        },
      };
    });
  }

  private async loadQueue(tx: Tx, u: AuthUser, id: string) {
    const [q] = await tx.select().from(s.queueEntries).where(eq(s.queueEntries.id, id));
    if (!q) throw notFound('queue_entry');
    const [a] = await tx.select().from(s.appointments).where(eq(s.appointments.id, q.appointmentId));
    if (u.role === 'arzt' && a.practitionerId !== u.prid) throw notFound('queue_entry');
    return { q, a };
  }

  private async step(u: AuthUser, id: string, fn: (tx: Tx, q: typeof s.queueEntries.$inferSelect, a: Appointment) => Promise<unknown>, action: string) {
    const q = await this.dbs.tenant(u.pid, async (tx) => {
      const { q, a } = await this.loadQueue(tx, u, id);
      await fn(tx, q, a);
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action, entityType: 'appointment', entityId: a.id });
      const [updated] = await tx.select().from(s.queueEntries).where(eq(s.queueEntries.id, id));
      return updated;
    });
    this.emit(u.pid, q.locationId);
    return q;
  }

  call(u: AuthUser, id: string, roomId?: string) {
    return this.step(u, id, async (tx, q, a) => {
      if (q.status !== 'waiting' && q.status !== 'called') throw unprocessable('not_waiting', 'Die Person wartet nicht mehr.');
      await tx.update(s.queueEntries).set({ status: 'called', calledAt: new Date(), roomId: roomId ?? a.roomId ?? null }).where(eq(s.queueEntries.id, id));
    }, 'queue.called');
  }

  start(u: AuthUser, id: string) {
    return this.step(u, id, async (tx, q, a) => {
      if (!['waiting', 'called'].includes(q.status)) throw unprocessable('not_waiting', 'Die Person wartet nicht mehr.');
      await tx.update(s.queueEntries).set({ status: 'in_room', startedAt: new Date(), calledAt: q.calledAt ?? new Date() }).where(eq(s.queueEntries.id, id));
      await this.booking.transition(tx, a, 'in_room', u.sub);
    }, 'queue.started');
  }

  finish(u: AuthUser, id: string) {
    return this.step(u, id, async (tx, q, a) => {
      if (q.status !== 'in_room') throw unprocessable('not_in_room', 'Die Behandlung wurde noch nicht begonnen.');
      await tx.update(s.queueEntries).set({ status: 'done', finishedAt: new Date() }).where(eq(s.queueEntries.id, id));
      await this.booking.transition(tx, a, 'done', u.sub);
    }, 'queue.finished');
  }

  left(u: AuthUser, id: string) {
    return this.step(u, id, async (tx, q, a) => {
      if (!['waiting', 'called'].includes(q.status)) throw unprocessable('not_waiting', 'Die Person wartet nicht mehr.');
      await tx.update(s.queueEntries).set({ status: 'left', finishedAt: new Date() }).where(eq(s.queueEntries.id, id));
      await this.booking.transition(tx, a, 'no_show', u.sub, 'Wartezimmer verlassen');
    }, 'queue.left');
  }

  /** Doctor button "next patient": the longest-waiting person of this doctor. */
  async callNext(u: AuthUser, roomId?: string) {
    const id = await this.dbs.tenant(u.pid, async (tx) => {
      const [next] = await tx
        .select({ id: s.queueEntries.id })
        .from(s.queueEntries)
        .innerJoin(s.appointments, eq(s.appointments.id, s.queueEntries.appointmentId))
        .where(and(eq(s.queueEntries.status, 'waiting'), eq(s.queueEntries.serviceDate, berlinDate()), eq(s.appointments.practitionerId, u.prid ?? '')))
        .orderBy(asc(s.appointments.startsAt), asc(s.queueEntries.arrivedAt))
        .limit(1);
      return next?.id;
    });
    if (!id) throw unprocessable('queue_empty', 'Niemand wartet gerade auf Sie.');
    return this.call(u, id, roomId);
  }

  todaysCode(u: AuthUser, locationId: string) {
    return { date: berlinDate(), code: checkInCode(locationId), validUntil: DateTime.now().setZone(PRACTICE_TZ).endOf('day').toISO() };
  }

  /** SSE for staff: tells the board to refetch. Only events of the user's own practice are forwarded. */
  staffStream(u: AuthUser): Observable<SseMessage> {
    return new Observable<SseMessage>((sub) => {
      const off = this.bus.on((e) => {
        if (e.practiceId === u.pid) sub.next({ type: 'queue', data: { locationId: e.locationId } });
      });
      const ping = setInterval(() => sub.next({ type: 'ping', data: {} }), 25_000);
      return () => {
        off();
        clearInterval(ping);
      };
    });
  }

  // ----- public waiting room screen: call numbers only, never names -----
  async screenByKey(key: string) {
    const [screen] = await this.dbs.system((tx) => tx.select().from(s.displayScreens).where(and(eq(s.displayScreens.publicKey, key), eq(s.displayScreens.isActive, true))));
    if (!screen) throw notFound('display');
    return screen;
  }

  async display(key: string) {
    const screen = await this.screenByKey(key);
    return this.dbs.tenant(screen.practiceId, async (tx) => {
      const [loc] = await tx.select().from(s.locations).where(eq(s.locations.id, screen.locationId));
      const [practice] = await tx.select({ name: s.practices.name }).from(s.practices).where(eq(s.practices.id, screen.practiceId));
      const called = await tx
        .select({ number: s.queueEntries.callNumber, room: s.rooms.name, calledAt: s.queueEntries.calledAt })
        .from(s.queueEntries)
        .leftJoin(s.rooms, eq(s.rooms.id, s.queueEntries.roomId))
        .where(and(eq(s.queueEntries.locationId, screen.locationId), eq(s.queueEntries.serviceDate, berlinDate()), inArray(s.queueEntries.status, ['called', 'in_room'])))
        .orderBy(desc(s.queueEntries.calledAt))
        .limit(6);
      const [{ waiting }] = await tx
        .select({ waiting: sql<number>`count(*)::int` })
        .from(s.queueEntries)
        .where(and(eq(s.queueEntries.locationId, screen.locationId), eq(s.queueEntries.serviceDate, berlinDate()), eq(s.queueEntries.status, 'waiting')));
      return { practiceName: practice.name, locationName: loc.name, called, waiting, updatedAt: new Date().toISOString() };
    });
  }

  async displayStream(key: string): Promise<Observable<SseMessage>> {
    const screen = await this.screenByKey(key);
    return new Observable<SseMessage>((sub) => {
      const push = () => this.display(key).then((d) => sub.next({ type: 'display', data: d })).catch(() => undefined);
      void push();
      const off = this.bus.on((e) => {
        if (e.locationId === screen.locationId) void push();
      });
      const ping = setInterval(() => sub.next({ type: 'ping', data: {} }), 25_000);
      return () => {
        off();
        clearInterval(ping);
      };
    });
  }
}
