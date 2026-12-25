import { Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import { DateTime } from 'luxon';
import { AuditService } from '../common/audit.service.js';
import type { AuthUser } from '../common/auth/auth.types.js';
import { notFound, unprocessable } from '../common/http/problem.js';
import { DbService, Tx } from '../database/db.service.js';
import * as s from '../database/schema.js';
import { JobsService } from '../jobs/jobs.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { berlinDate, computeSlots, dayBounds, PRACTICE_TZ, toRange } from '../scheduling/slot-engine.js';
import { SchedulingService } from '../scheduling/scheduling.service.js';
import type * as d from './appointments.dto.js';
import { Appointment, BookingService } from './booking.service.js';

const patientName = sql<string>`coalesce(${s.patients.lastName} || ', ' || ${s.patients.firstName}, 'Gelöscht')`;
const practitionerName = sql<string>`trim(${s.practitioners.title} || ' ' || ${s.practitioners.firstName} || ' ' || ${s.practitioners.lastName})`;

@Injectable()
export class AppointmentsService {
  constructor(
    private readonly dbs: DbService,
    private readonly booking: BookingService,
    private readonly scheduling: SchedulingService,
    private readonly notifications: NotificationsService,
    private readonly jobs: JobsService,
    private readonly audit: AuditService,
  ) {}

  /** Doctors only see their own appointments. */
  private scope(u: AuthUser, practitionerId?: string) {
    if (u.role === 'arzt') return u.prid ?? '00000000-0000-0000-0000-000000000000';
    return practitionerId;
  }

  /** The pattern in the DTO lets 2026-02-31 through; dates that do not exist end here. */
  private daysBetween(from: string, to: string): number {
    const [a, b] = [from, to].map((d) => DateTime.fromISO(d, { zone: PRACTICE_TZ }));
    if (!a.isValid || !b.isValid) throw unprocessable('invalid_range', 'Ungültiges Datum.');
    return Math.round(b.diff(a, 'days').days);
  }

  private async load(tx: Tx, u: AuthUser, id: string): Promise<Appointment> {
    const [a] = await tx.select().from(s.appointments).where(eq(s.appointments.id, id));
    if (!a || (u.role === 'arzt' && a.practitionerId !== u.prid)) throw notFound('appointment');
    return a;
  }

  private async slug(tx: Tx, practiceId: string) {
    const [p] = await tx.select({ slug: s.practices.slug }).from(s.practices).where(eq(s.practices.id, practiceId));
    return p.slug;
  }

  /** Queue a patient message with a fresh manage link; returns the notification id to dispatch after commit. */
  async notifyPatient(tx: Tx, a: Appointment, kind: 'booking_confirmation' | 'change' | 'cancellation') {
    if (!a.patientId) return null;
    const slug = await this.slug(tx, a.practiceId);
    const link = kind === 'cancellation' ? `${BookingService.manageLink(slug, '').replace(/\/termin\/$/, '')}/buchen` : BookingService.manageLink(slug, await this.booking.createToken(tx, a, 'manage'));
    const n = await this.notifications.queue(tx, { practiceId: a.practiceId, patientId: a.patientId, appointmentId: a.id, kind, channel: 'email', link, when: a.startsAt });
    return n?.id ?? null;
  }

  async calendar(u: AuthUser, q: d.CalendarQuery) {
    this.daysBetween(q.from, q.to);
    const from = dayBounds(q.from).start;
    const to = dayBounds(q.to).end;
    const practitionerId = this.scope(u, q.practitionerId);
    return this.dbs.tenant(u.pid, async (tx) => {
      const appointments = await tx
        .select({
          id: s.appointments.id, startsAt: s.appointments.startsAt, endsAt: s.appointments.endsAt, status: s.appointments.status, source: s.appointments.source,
          practitionerId: s.appointments.practitionerId, roomId: s.appointments.roomId, patientId: s.appointments.patientId, seriesId: s.appointments.seriesId,
          typeId: s.appointmentTypes.id, typeName: s.appointmentTypes.name, typeColor: s.appointmentTypes.color, patientName, insuranceType: s.appointments.insuranceType,
        })
        .from(s.appointments)
        .innerJoin(s.appointmentTypes, eq(s.appointmentTypes.id, s.appointments.appointmentTypeId))
        .leftJoin(s.patients, eq(s.patients.id, s.appointments.patientId))
        .where(and(
          gte(s.appointments.startsAt, from), lt(s.appointments.startsAt, to),
          practitionerId ? eq(s.appointments.practitionerId, practitionerId) : undefined,
          q.roomId ? eq(s.appointments.roomId, q.roomId) : undefined,
          sql`${s.appointments.status} <> 'cancelled'`,
        ))
        .orderBy(asc(s.appointments.startsAt));
      const blocks = await tx.select().from(s.blocks).where(and(
        lt(s.blocks.startsAt, to), gte(s.blocks.endsAt, from),
        practitionerId ? eq(s.blocks.practitionerId, practitionerId) : undefined,
      ));
      const absences = await tx.select().from(s.absences).where(and(
        lt(s.absences.startsAt, to), gte(s.absences.endsAt, from),
        practitionerId ? eq(s.absences.practitionerId, practitionerId) : undefined,
      ));
      return { appointments, blocks, absences };
    });
  }

  async get(u: AuthUser, id: string) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const a = await this.load(tx, u, id);
      const [type] = await tx.select().from(s.appointmentTypes).where(eq(s.appointmentTypes.id, a.appointmentTypeId));
      const [practitioner] = await tx.select({ id: s.practitioners.id, name: practitionerName }).from(s.practitioners).where(eq(s.practitioners.id, a.practitionerId));
      const [patient] = a.patientId ? await tx.select().from(s.patients).where(eq(s.patients.id, a.patientId)) : [null];
      const [room] = a.roomId ? await tx.select().from(s.rooms).where(eq(s.rooms.id, a.roomId)) : [null];
      const events = await tx.select().from(s.appointmentStatusEvents).where(eq(s.appointmentStatusEvents.appointmentId, id)).orderBy(asc(s.appointmentStatusEvents.createdAt));
      const notifications = await tx.select().from(s.notifications).where(eq(s.notifications.appointmentId, id)).orderBy(desc(s.notifications.createdAt));
      const [queue] = await tx.select().from(s.queueEntries).where(eq(s.queueEntries.appointmentId, id));
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'appointment.viewed', entityType: 'appointment', entityId: id });
      return { ...a, type, practitioner, patient, room, events, notifications, queue: queue ?? null };
    });
  }

  slots(u: AuthUser, q: d.SlotsQuery) {
    return this.dbs.tenant(u.pid, (tx) =>
      this.scheduling.findSlots(tx, { practiceId: u.pid, appointmentTypeId: q.appointmentTypeId, practitionerId: q.practitionerId, from: q.from, to: q.to, online: false, limit: 400 }),
    );
  }

  async create(u: AuthUser, dto: d.CreateAppointmentDto) {
    const { a, nid } = await this.dbs.tenant(u.pid, async (tx) => {
      const a = await this.booking.book(tx, { practiceId: u.pid, appointmentTypeId: dto.appointmentTypeId, practitionerId: dto.practitionerId, start: dto.start, patientId: dto.patientId, source: dto.source, status: 'confirmed', online: false, createdBy: u.sub, orgNote: dto.orgNote });
      const nid = await this.notifyPatient(tx, a, 'booking_confirmation');
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'appointment.created', entityType: 'appointment', entityId: a.id, metadata: { source: dto.source } });
      return { a, nid };
    });
    await this.notifications.dispatch(u.pid, [nid]);
    return a;
  }

  async move(u: AuthUser, id: string, dto: d.MoveAppointmentDto) {
    const { a, nid } = await this.dbs.tenant(u.pid, async (tx) => {
      const before = await this.load(tx, u, id);
      const a = await this.booking.move(tx, before, dto.start, dto.practitionerId, u.sub);
      const nid = dto.notify === false ? null : await this.notifyPatient(tx, a, 'change');
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'appointment.moved', entityType: 'appointment', entityId: id, metadata: { from: before.startsAt, to: a.startsAt } });
      return { a, nid };
    });
    await this.notifications.dispatch(u.pid, [nid]);
    return a;
  }

  async cancel(u: AuthUser, id: string, dto: d.CancelDto) {
    const { a, nid } = await this.dbs.tenant(u.pid, async (tx) => {
      const before = await this.load(tx, u, id);
      const a = await this.booking.transition(tx, before, 'cancelled', u.sub, dto.reason ?? 'Praxis');
      const nid = await this.notifyPatient(tx, a, 'cancellation');
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'appointment.cancelled', entityType: 'appointment', entityId: id });
      return { a, nid };
    });
    await this.notifications.dispatch(u.pid, [nid]);
    if (a.startsAt > new Date()) await this.jobs.send('waitlist.offer', { practiceId: u.pid, appointmentId: a.id });
    return a;
  }

  async setStatus(u: AuthUser, id: string, dto: d.StatusDto) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const a = await this.booking.transition(tx, await this.load(tx, u, id), dto.status, u.sub, dto.note);
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: `appointment.${dto.status}`, entityType: 'appointment', entityId: id });
      return a;
    });
  }

  /**
   * Doctor is ill: move all of one day's open appointments to another doctor (same time if free,
   * otherwise the next free slot that day or on toDate). Each appointment is its own savepoint,
   * so one that cannot be placed does not undo the others.
   */
  async bulkMove(u: AuthUser, dto: d.BulkMoveDto) {
    const target = dto.toPractitionerId ?? dto.fromPractitionerId;
    const targetDate = dto.toDate ?? dto.date;
    if (target === dto.fromPractitionerId && targetDate === dto.date) throw unprocessable('nothing_to_move', 'Bitte eine andere Ärztin/einen anderen Arzt oder ein anderes Datum wählen.');
    const day = dayBounds(dto.date);
    const result = await this.dbs.tenant(u.pid, async (tx) => {
      const list = await tx.select().from(s.appointments).where(and(
        eq(s.appointments.practitionerId, dto.fromPractitionerId), gte(s.appointments.startsAt, day.start), lt(s.appointments.startsAt, day.end),
        inArray(s.appointments.status, ['pending', 'confirmed']),
      )).orderBy(asc(s.appointments.startsAt));
      const moved: { id: string; from: Date; to: Date }[] = [];
      const failed: { id: string; from: Date }[] = [];
      const nids: (string | null)[] = [];
      for (const a of list) {
        const local = DateTime.fromJSDate(a.startsAt, { zone: PRACTICE_TZ });
        const sameTime = DateTime.fromISO(`${targetDate}T${local.toFormat('HH:mm')}`, { zone: PRACTICE_TZ }).toISO()!;
        try {
          const updated = await tx.transaction(async (sp) => {
            try {
              return await this.booking.move(sp, a, sameTime, target, u.sub);
            } catch {
              const q = await this.scheduling.buildQuery(sp, { practiceId: u.pid, appointmentTypeId: a.appointmentTypeId, practitionerId: target, from: targetDate, to: targetDate, online: false, ignoreAppointmentId: a.id });
              const next = computeSlots(q).find((x) => new Date(x.start) >= (targetDate === dto.date ? a.startsAt : new Date(0)));
              if (!next) throw new Error('no slot');
              return this.booking.move(sp, a, next.start, target, u.sub);
            }
          });
          moved.push({ id: a.id, from: a.startsAt, to: updated.startsAt });
          nids.push(await this.notifyPatient(tx, updated, 'change'));
        } catch {
          failed.push({ id: a.id, from: a.startsAt });
        }
      }
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'appointment.bulk_moved', entityType: 'practitioner', entityId: dto.fromPractitionerId, metadata: { date: dto.date, moved: moved.length, failed: failed.length } });
      return { moved, failed, nids };
    });
    await this.notifications.dispatch(u.pid, result.nids);
    return { moved: result.moved, failed: result.failed };
  }

  /** A treatment series is all-or-nothing: if one date is taken, nothing is booked. */
  async series(u: AuthUser, dto: d.SeriesDto) {
    const { appointments, nids } = await this.dbs.tenant(u.pid, async (tx) => {
      const [series] = await tx.insert(s.appointmentSeries).values({ practiceId: u.pid, patientId: dto.patientId, appointmentTypeId: dto.appointmentTypeId, title: dto.title, count: dto.count, intervalDays: dto.intervalDays, createdBy: u.sub }).returning();
      const appointments: Appointment[] = [];
      const first = DateTime.fromISO(dto.firstStart, { zone: PRACTICE_TZ });
      for (let i = 0; i < dto.count; i++) {
        const start = first.plus({ days: i * dto.intervalDays }).toISO()!;
        try {
          appointments.push(await this.booking.book(tx, { practiceId: u.pid, appointmentTypeId: dto.appointmentTypeId, practitionerId: dto.practitionerId, start, patientId: dto.patientId, source: 'phone', status: 'confirmed', online: false, createdBy: u.sub, seriesId: series.id }));
        } catch {
          throw unprocessable('series_conflict', `Termin ${i + 1} der Serie (${first.plus({ days: i * dto.intervalDays }).setLocale('de').toFormat('dd.MM.yyyy HH:mm')}) ist nicht frei.`);
        }
      }
      const nids = [await this.notifyPatient(tx, appointments[0], 'booking_confirmation')];
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'appointment.series_created', entityType: 'appointment_series', entityId: series.id, metadata: { count: dto.count } });
      return { appointments, nids };
    });
    await this.notifications.dispatch(u.pid, nids);
    return appointments;
  }

  listBlocks(u: AuthUser, q: d.CalendarQuery) {
    return this.dbs.tenant(u.pid, (tx) =>
      tx.select().from(s.blocks).where(and(lt(s.blocks.startsAt, dayBounds(q.to).end), gte(s.blocks.endsAt, dayBounds(q.from).start))).orderBy(asc(s.blocks.startsAt)),
    );
  }

  createBlock(u: AuthUser, dto: d.BlockDto) {
    if (!dto.practitionerId && !dto.roomId) throw unprocessable('block_target', 'Bitte Ärztin/Arzt oder Raum wählen.');
    if (new Date(dto.endsAt) <= new Date(dto.startsAt)) throw unprocessable('invalid_period', 'Ende muss nach dem Beginn liegen.');
    return this.dbs.tenant(u.pid, async (tx) => {
      const [b] = await tx.insert(s.blocks).values({ ...dto, startsAt: new Date(dto.startsAt), endsAt: new Date(dto.endsAt), practiceId: u.pid, createdBy: u.sub }).returning();
      const period = toRange(dto.startsAt, dto.endsAt);
      const rows: (typeof s.appointmentResources.$inferInsert)[] = [];
      if (dto.practitionerId) rows.push({ practiceId: u.pid, blockId: b.id, resourceKind: 'practitioner', resourceId: dto.practitionerId, period });
      if (dto.roomId) rows.push({ practiceId: u.pid, blockId: b.id, resourceKind: 'room', resourceId: dto.roomId, period });
      await tx.insert(s.appointmentResources).values(rows); // the same EXCLUDE constraint refuses blocking over booked time
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'block.created', entityType: 'block', entityId: b.id });
      return b;
    });
  }

  deleteBlock(u: AuthUser, id: string) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [b] = await tx.delete(s.blocks).where(eq(s.blocks.id, id)).returning();
      if (!b) throw notFound('block');
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'block.deleted', entityType: 'block', entityId: id });
    });
  }

  /** Numbers for the staff start page. */
  dashboard(u: AuthUser) {
    const today = dayBounds(DateTime.now().setZone(PRACTICE_TZ).toISODate()!);
    const practitionerId = this.scope(u);
    return this.dbs.tenant(u.pid, async (tx) => {
      const rows = await tx
        .select({ status: s.appointments.status, n: sql<number>`count(*)::int` })
        .from(s.appointments)
        .where(and(gte(s.appointments.startsAt, today.start), lt(s.appointments.startsAt, today.end), practitionerId ? eq(s.appointments.practitionerId, practitionerId) : undefined))
        .groupBy(s.appointments.status);
      const by = Object.fromEntries(rows.map((r) => [r.status, r.n]));
      const [{ pending }] = await tx.select({ pending: sql<number>`count(*)::int` }).from(s.appointments).where(and(eq(s.appointments.status, 'pending'), gte(s.appointments.startsAt, new Date())));
      const [{ waitlist }] = await tx.select({ waitlist: sql<number>`count(*)::int` }).from(s.waitlistEntries).where(eq(s.waitlistEntries.status, 'waiting'));
      const [{ online7 }] = await tx.select({ online7: sql<number>`count(*)::int` }).from(s.appointments).where(and(eq(s.appointments.source, 'online'), gte(s.appointments.createdAt, new Date(Date.now() - 7 * 86_400_000))));
      const next = await tx
        .select({ id: s.appointments.id, startsAt: s.appointments.startsAt, status: s.appointments.status, patientName, typeName: s.appointmentTypes.name, practitionerName })
        .from(s.appointments)
        .innerJoin(s.appointmentTypes, eq(s.appointmentTypes.id, s.appointments.appointmentTypeId))
        .innerJoin(s.practitioners, eq(s.practitioners.id, s.appointments.practitionerId))
        .leftJoin(s.patients, eq(s.patients.id, s.appointments.patientId))
        .where(and(gte(s.appointments.startsAt, new Date()), lt(s.appointments.startsAt, today.end), inArray(s.appointments.status, ['confirmed', 'arrived']), practitionerId ? eq(s.appointments.practitionerId, practitionerId) : undefined))
        .orderBy(asc(s.appointments.startsAt))
        .limit(8);
      return {
        today: { total: Object.values(by).reduce((a: number, b) => a + (b as number), 0) - (by.cancelled ?? 0), ...by },
        pendingConfirmations: pending,
        waitlist,
        onlineBookingsLast7Days: online7,
        next,
      };
    });
  }

  /**
   * One practice day for the picture on the start page: appointments with their waiting room times,
   * opening hours, absences and the neighbouring days that have appointments. Doctors get their own lane only.
   */
  dashboardDay(u: AuthUser, date: string) {
    const parsed = DateTime.fromISO(date, { zone: PRACTICE_TZ });
    if (!parsed.isValid) throw unprocessable('invalid_range', 'Ungültiges Datum.');
    const day = dayBounds(date);
    const practitionerId = this.scope(u);
    return this.dbs.tenant(u.pid, async (tx) => {
      const mine = practitionerId ? eq(s.appointments.practitionerId, practitionerId) : undefined;
      const notCancelled = sql`${s.appointments.status} <> 'cancelled'`;
      const appointments = await tx
        .select({
          id: s.appointments.id, startsAt: s.appointments.startsAt, endsAt: s.appointments.endsAt, status: s.appointments.status, source: s.appointments.source,
          practitionerId: s.appointments.practitionerId, locationId: s.appointments.locationId,
          typeId: s.appointmentTypes.id, typeName: s.appointmentTypes.name, typeColor: s.appointmentTypes.color, patientName,
          callNumber: s.queueEntries.callNumber, queueStatus: s.queueEntries.status, arrivedAt: s.queueEntries.arrivedAt,
          calledAt: s.queueEntries.calledAt, startedAt: s.queueEntries.startedAt, finishedAt: s.queueEntries.finishedAt, roomName: s.rooms.name,
        })
        .from(s.appointments)
        .innerJoin(s.appointmentTypes, eq(s.appointmentTypes.id, s.appointments.appointmentTypeId))
        .leftJoin(s.patients, eq(s.patients.id, s.appointments.patientId))
        .leftJoin(s.queueEntries, eq(s.queueEntries.appointmentId, s.appointments.id))
        .leftJoin(s.rooms, eq(s.rooms.id, s.queueEntries.roomId))
        .where(and(gte(s.appointments.startsAt, day.start), lt(s.appointments.startsAt, day.end), mine, notCancelled))
        .orderBy(asc(s.appointments.startsAt));
      const hours = await tx
        .select({ practitionerId: s.workingHours.practitionerId, startTime: s.workingHours.startTime, endTime: s.workingHours.endTime })
        .from(s.workingHours)
        .where(and(eq(s.workingHours.weekday, parsed.weekday), practitionerId ? eq(s.workingHours.practitionerId, practitionerId) : undefined))
        .orderBy(asc(s.workingHours.startTime));
      const absences = await tx
        .select({ practitionerId: s.absences.practitionerId, startsAt: s.absences.startsAt, endsAt: s.absences.endsAt, reason: s.absences.reason })
        .from(s.absences)
        .where(and(lt(s.absences.startsAt, day.end), sql`${s.absences.endsAt} > ${day.start.toISOString()}::timestamptz`, practitionerId ? eq(s.absences.practitionerId, practitionerId) : undefined));
      const [holiday] = await tx
        .select({ name: s.publicHolidays.name })
        .from(s.publicHolidays)
        .innerJoin(s.holidayCalendars, eq(s.holidayCalendars.id, s.publicHolidays.calendarId))
        .innerJoin(s.practices, eq(s.practices.state, s.holidayCalendars.state))
        .where(and(eq(s.practices.id, u.pid), eq(s.publicHolidays.date, date)));
      const [before] = await tx.select({ at: s.appointments.startsAt }).from(s.appointments).where(and(lt(s.appointments.startsAt, day.start), mine, notCancelled)).orderBy(desc(s.appointments.startsAt)).limit(1);
      const [after] = await tx.select({ at: s.appointments.startsAt }).from(s.appointments).where(and(gte(s.appointments.startsAt, day.end), mine, notCancelled)).orderBy(asc(s.appointments.startsAt)).limit(1);
      return {
        date,
        holiday: holiday?.name ?? null,
        previous: before ? berlinDate(before.at) : null,
        next: after ? berlinDate(after.at) : null,
        appointments,
        hours,
        absences,
      };
    });
  }

  /** Counts per day, per type and per hour for the charts on the start page. Same scope as the calendar: doctors see their own figures only. */
  dashboardSeries(u: AuthUser, q: d.SeriesQuery) {
    const span = this.daysBetween(q.from, q.to);
    if (span < 0) throw unprocessable('invalid_range', 'Ungültiger Zeitraum.');
    if (span > 100) throw unprocessable('range_too_long', 'Maximal 100 Tage.');
    const practitionerId = this.scope(u, q.practitionerId);
    return this.dbs.tenant(u.pid, async (tx) => {
      const local = sql`(${s.appointments.startsAt} at time zone 'Europe/Berlin')`;
      const where = and(
        gte(s.appointments.startsAt, dayBounds(q.from).start), lt(s.appointments.startsAt, dayBounds(q.to).end),
        practitionerId ? eq(s.appointments.practitionerId, practitionerId) : undefined,
      );
      const count = (condition: ReturnType<typeof sql>) => sql<number>`count(*) filter (where ${condition})::int`;
      const kept = sql`${s.appointments.status} <> 'cancelled'`;
      const wait = sql`extract(epoch from (coalesce(${s.queueEntries.calledAt}, ${s.queueEntries.startedAt}) - ${s.queueEntries.arrivedAt})) / 60`;
      const waits = { waitMinutes: sql<number>`coalesce(round(sum(${wait})), 0)::int`, waited: sql<number>`count(${wait})::int` };
      const days = await tx
        .select({
          date: sql<string>`to_char(${local}, 'YYYY-MM-DD')`, practitionerId: s.appointments.practitionerId,
          appointments: count(kept), done: count(sql`${s.appointments.status} = 'done'`), noShows: count(sql`${s.appointments.status} = 'no_show'`), cancelled: count(sql`${s.appointments.status} = 'cancelled'`),
          online: count(sql`${kept} and ${s.appointments.source} = 'online'`), phone: count(sql`${kept} and ${s.appointments.source} = 'phone'`), walkIn: count(sql`${kept} and ${s.appointments.source} = 'walk_in'`),
          recall: count(sql`${kept} and ${s.appointments.source} = 'recall'`), waitlist: count(sql`${kept} and ${s.appointments.source} = 'waitlist'`), ...waits,
        })
        .from(s.appointments)
        .leftJoin(s.queueEntries, eq(s.queueEntries.appointmentId, s.appointments.id))
        .where(where)
        .groupBy(sql`1`, s.appointments.practitionerId)
        .orderBy(sql`1`);
      const types = await tx
        .select({ typeId: s.appointmentTypes.id, name: s.appointmentTypes.name, color: s.appointmentTypes.color, practitionerId: s.appointments.practitionerId, appointments: count(kept), noShows: count(sql`${s.appointments.status} = 'no_show'`) })
        .from(s.appointments)
        .innerJoin(s.appointmentTypes, eq(s.appointmentTypes.id, s.appointments.appointmentTypeId))
        .where(where)
        .groupBy(s.appointmentTypes.id, s.appointmentTypes.name, s.appointmentTypes.color, s.appointments.practitionerId)
        .orderBy(asc(s.appointmentTypes.name));
      const hours = await tx
        .select({ weekday: sql<number>`extract(isodow from ${local})::int`, hour: sql<number>`extract(hour from ${local})::int`, practitionerId: s.appointments.practitionerId, appointments: count(kept), ...waits })
        .from(s.appointments)
        .leftJoin(s.queueEntries, eq(s.queueEntries.appointmentId, s.appointments.id))
        .where(where)
        .groupBy(sql`1`, sql`2`, s.appointments.practitionerId)
        .orderBy(sql`1`, sql`2`);
      return { range: { from: q.from, to: q.to }, days, types, hours };
    });
  }
}
