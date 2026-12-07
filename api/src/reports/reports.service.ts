import { Injectable, OnModuleInit } from '@nestjs/common';
import { and, asc, eq, gte, lte, sql } from 'drizzle-orm';
import { DateTime } from 'luxon';
import type { AuthUser } from '../common/auth/auth.types.js';
import { unprocessable } from '../common/http/problem.js';
import { DbService, Tx } from '../database/db.service.js';
import * as s from '../database/schema.js';
import { JobsService } from '../jobs/jobs.service.js';
import { berlinDate, localDateTime, PRACTICE_TZ } from '../scheduling/slot-engine.js';

export interface Range {
  from: string;
  to: string;
}

const inRange = (r: Range) =>
  sql`(${s.appointments.startsAt} at time zone 'Europe/Berlin')::date between ${r.from}::date and ${r.to}::date`;

@Injectable()
export class ReportsService implements OnModuleInit {
  constructor(
    private readonly dbs: DbService,
    private readonly jobs: JobsService,
  ) {}

  onModuleInit() {
    this.jobs.register('stats.daily', () => this.refreshAll(), '15 0 * * *');
  }

  private check(r: Range) {
    if (r.to < r.from) throw unprocessable('invalid_range', 'Ungültiger Zeitraum.');
    if (DateTime.fromISO(r.to).diff(DateTime.fromISO(r.from), 'days').days > 400) throw unprocessable('range_too_long', 'Maximal 400 Tage.');
  }

  /** Planned working minutes per practitioner and day, minus absences and holidays. */
  static async capacity(tx: Tx, practiceId: string, r: Range): Promise<Map<string, Map<string, number>>> {
    const [practice] = await tx.select().from(s.practices).where(eq(s.practices.id, practiceId));
    const pracs = await tx.select().from(s.practitioners).where(eq(s.practitioners.isActive, true));
    const windows = await tx.select().from(s.workingHours);
    const absences = await tx.select().from(s.absences);
    const holidays = new Set(
      (await tx.select({ date: s.publicHolidays.date }).from(s.publicHolidays).innerJoin(s.holidayCalendars, eq(s.holidayCalendars.id, s.publicHolidays.calendarId)).where(eq(s.holidayCalendars.state, practice.state))).map((h) => h.date),
    );
    const out = new Map<string, Map<string, number>>();
    for (const p of pracs) {
      const perDay = new Map<string, number>();
      for (let d = DateTime.fromISO(r.from, { zone: PRACTICE_TZ }); d.toISODate()! <= r.to; d = d.plus({ days: 1 })) {
        const date = d.toISODate()!;
        if (holidays.has(date)) continue;
        let minutes = 0;
        for (const w of windows.filter((x) => x.practitionerId === p.id && x.weekday === d.weekday)) {
          const ws = localDateTime(date, w.startTime).toMillis();
          const we = localDateTime(date, w.endTime).toMillis();
          let m = (we - ws) / 60000;
          for (const a of absences.filter((x) => x.practitionerId === p.id)) {
            const os = Math.max(ws, a.startsAt.getTime());
            const oe = Math.min(we, a.endsAt.getTime());
            if (oe > os) m -= (oe - os) / 60000;
          }
          minutes += Math.max(0, m);
        }
        if (minutes) perDay.set(date, minutes);
      }
      out.set(p.id, perDay);
    }
    return out;
  }

  /** Recomputes daily_stats for a practice and date range (nightly job, seeding, "refresh" button). */
  async refresh(tx: Tx, practiceId: string, r: Range) {
    const rows = await tx.execute<{
      day: string; total: number; done: number; no_shows: number; cancelled: number; online: number; phone: number; reminded: number; reminded_no_shows: number; booked_minutes: number; avg_wait: number | null;
    }>(sql`
      select to_char(a.starts_at at time zone 'Europe/Berlin', 'YYYY-MM-DD') as day,
        count(*) filter (where a.status <> 'cancelled')::int as total,
        count(*) filter (where a.status = 'done')::int as done,
        count(*) filter (where a.status = 'no_show')::int as no_shows,
        count(*) filter (where a.status = 'cancelled')::int as cancelled,
        count(*) filter (where a.source = 'online' and a.status <> 'cancelled')::int as online,
        count(*) filter (where a.source in ('phone','walk_in') and a.status <> 'cancelled')::int as phone,
        count(*) filter (where a.reminder_sent_at is not null and a.status <> 'cancelled')::int as reminded,
        count(*) filter (where a.reminder_sent_at is not null and a.status = 'no_show')::int as reminded_no_shows,
        coalesce(sum(extract(epoch from (a.ends_at - a.starts_at)) / 60) filter (where a.status <> 'cancelled'), 0)::int as booked_minutes,
        round(avg(extract(epoch from (coalesce(q.called_at, q.started_at) - q.arrived_at)) / 60) filter (where q.called_at is not null or q.started_at is not null))::int as avg_wait
      from appointments a left join queue_entries q on q.appointment_id = a.id
      where (a.starts_at at time zone 'Europe/Berlin')::date between ${r.from}::date and ${r.to}::date
      group by 1`);
    const cap = await ReportsService.capacity(tx, practiceId, r);
    await tx.delete(s.dailyStats).where(and(gte(s.dailyStats.date, r.from), lte(s.dailyStats.date, r.to)));
    const values = rows.rows.map((x) => ({
      practiceId, date: x.day, total: x.total, done: x.done, noShows: x.no_shows, cancelled: x.cancelled, online: x.online, phone: x.phone,
      reminded: x.reminded, remindedNoShows: x.reminded_no_shows, avgWaitMinutes: x.avg_wait, bookedMinutes: x.booked_minutes,
      capacityMinutes: [...cap.values()].reduce((sum, m) => sum + (m.get(x.day) ?? 0), 0),
    }));
    for (let i = 0; i < values.length; i += 500) await tx.insert(s.dailyStats).values(values.slice(i, i + 500));
  }

  async refreshAll() {
    const practices = await this.dbs.db.select({ id: s.practices.id }).from(s.practices);
    const r = { from: DateTime.now().setZone(PRACTICE_TZ).minus({ days: 7 }).toISODate()!, to: berlinDate() };
    for (const p of practices) await this.dbs.tenant(p.id, (tx) => this.refresh(tx, p.id, r));
    return { practices: practices.length };
  }

  async refreshNow(u: AuthUser, r: Range) {
    this.check(r);
    await this.dbs.tenant(u.pid, (tx) => this.refresh(tx, u.pid, r));
    return { ok: true };
  }

  overview(u: AuthUser, r: Range) {
    this.check(r);
    return this.dbs.tenant(u.pid, async (tx) => {
      const days = await tx.select().from(s.dailyStats).where(and(gte(s.dailyStats.date, r.from), lte(s.dailyStats.date, r.to))).orderBy(asc(s.dailyStats.date));
      const sum = (k: keyof (typeof days)[number]) => days.reduce((a, d) => a + (Number(d[k]) || 0), 0);
      const total = sum('total');
      const finished = sum('done') + sum('noShows');
      const waits = days.filter((d) => d.avgWaitMinutes !== null);
      return {
        range: r,
        totals: { appointments: total, done: sum('done'), noShows: sum('noShows'), cancelled: sum('cancelled'), online: sum('online'), phone: sum('phone') },
        noShowRate: finished ? sum('noShows') / finished : 0,
        onlineShare: total ? sum('online') / total : 0,
        utilization: sum('capacityMinutes') ? sum('bookedMinutes') / sum('capacityMinutes') : 0,
        avgWaitMinutes: waits.length ? Math.round(waits.reduce((a, d) => a + (d.avgWaitMinutes ?? 0), 0) / waits.length) : null,
        series: days.map((d) => ({
          date: d.date, appointments: d.total, noShows: d.noShows, online: d.online, avgWaitMinutes: d.avgWaitMinutes,
          utilization: d.capacityMinutes ? d.bookedMinutes / d.capacityMinutes : 0,
        })),
      };
    });
  }

  noShows(u: AuthUser, r: Range) {
    this.check(r);
    return this.dbs.tenant(u.pid, async (tx) => {
      const base = { finished: sql<number>`count(*) filter (where ${s.appointments.status} in ('done','no_show'))::int`, noShows: sql<number>`count(*) filter (where ${s.appointments.status} = 'no_show')::int` };
      const byType = await tx.select({ key: s.appointmentTypes.name, ...base }).from(s.appointments).innerJoin(s.appointmentTypes, eq(s.appointmentTypes.id, s.appointments.appointmentTypeId)).where(inRange(r)).groupBy(s.appointmentTypes.name).orderBy(s.appointmentTypes.name);
      const byWeekday = await tx.select({ key: sql<number>`extract(isodow from ${s.appointments.startsAt} at time zone 'Europe/Berlin')::int`, ...base }).from(s.appointments).where(inRange(r)).groupBy(sql`1`).orderBy(sql`1`);
      const byInsurance = await tx.select({ key: s.appointments.insuranceType, ...base }).from(s.appointments).where(inRange(r)).groupBy(s.appointments.insuranceType);
      const bySource = await tx.select({ key: s.appointments.source, ...base }).from(s.appointments).where(inRange(r)).groupBy(s.appointments.source);
      return { byType, byWeekday, byInsurance, bySource };
    });
  }

  utilization(u: AuthUser, r: Range) {
    this.check(r);
    return this.dbs.tenant(u.pid, async (tx) => {
      const cap = await ReportsService.capacity(tx, u.pid, r);
      const booked = await tx
        .select({ practitionerId: s.appointments.practitionerId, minutes: sql<number>`coalesce(sum(extract(epoch from (${s.appointments.endsAt} - ${s.appointments.startsAt})) / 60), 0)::int`, count: sql<number>`count(*)::int` })
        .from(s.appointments)
        .where(and(inRange(r), sql`${s.appointments.status} <> 'cancelled'`))
        .groupBy(s.appointments.practitionerId);
      const pracs = await tx.select().from(s.practitioners).orderBy(asc(s.practitioners.lastName));
      return pracs.map((p) => {
        const capacity = [...(cap.get(p.id)?.values() ?? [])].reduce((a, b) => a + b, 0);
        const b = booked.find((x) => x.practitionerId === p.id);
        return { practitionerId: p.id, name: `${p.title} ${p.firstName} ${p.lastName}`.trim(), color: p.color, appointments: b?.count ?? 0, bookedMinutes: b?.minutes ?? 0, capacityMinutes: capacity, utilization: capacity ? (b?.minutes ?? 0) / capacity : 0 };
      });
    });
  }

  waitTimes(u: AuthUser, r: Range) {
    this.check(r);
    return this.dbs.tenant(u.pid, async (tx) => {
      const wait = sql<number>`round(avg(extract(epoch from (coalesce(${s.queueEntries.calledAt}, ${s.queueEntries.startedAt}) - ${s.queueEntries.arrivedAt})) / 60))::int`;
      const where = and(gte(s.queueEntries.serviceDate, r.from), lte(s.queueEntries.serviceDate, r.to), sql`coalesce(${s.queueEntries.calledAt}, ${s.queueEntries.startedAt}) is not null`);
      const byHour = await tx.select({ hour: sql<number>`extract(hour from ${s.queueEntries.arrivedAt} at time zone 'Europe/Berlin')::int`, avgWait: wait, n: sql<number>`count(*)::int` }).from(s.queueEntries).where(where).groupBy(sql`1`).orderBy(sql`1`);
      const byPractitioner = await tx
        .select({ name: sql<string>`trim(${s.practitioners.title} || ' ' || ${s.practitioners.lastName})`, avgWait: wait, n: sql<number>`count(*)::int` })
        .from(s.queueEntries)
        .innerJoin(s.appointments, eq(s.appointments.id, s.queueEntries.appointmentId))
        .innerJoin(s.practitioners, eq(s.practitioners.id, s.appointments.practitionerId))
        .where(where)
        .groupBy(sql`1`)
        .orderBy(sql`1`);
      return { byHour, byPractitioner };
    });
  }

  sources(u: AuthUser, r: Range) {
    this.check(r);
    return this.dbs.tenant(u.pid, (tx) =>
      tx.select({ source: s.appointments.source, count: sql<number>`count(*)::int` }).from(s.appointments).where(and(inRange(r), sql`${s.appointments.status} <> 'cancelled'`)).groupBy(s.appointments.source),
    );
  }

  /** Does a reminder lower the no-show rate? Compares finished appointments with and without one. */
  reminderEffect(u: AuthUser, r: Range) {
    this.check(r);
    return this.dbs.tenant(u.pid, async (tx) => {
      const rows = await tx
        .select({
          reminded: sql<boolean>`${s.appointments.reminderSentAt} is not null`,
          finished: sql<number>`count(*) filter (where ${s.appointments.status} in ('done','no_show'))::int`,
          noShows: sql<number>`count(*) filter (where ${s.appointments.status} = 'no_show')::int`,
        })
        .from(s.appointments)
        .where(inRange(r))
        .groupBy(sql`1`);
      const pick = (v: boolean) => rows.find((x) => x.reminded === v) ?? { finished: 0, noShows: 0 };
      const w = pick(true);
      const wo = pick(false);
      return {
        withReminder: { ...w, rate: w.finished ? w.noShows / w.finished : 0 },
        withoutReminder: { ...wo, rate: wo.finished ? wo.noShows / wo.finished : 0 },
      };
    });
  }
}
