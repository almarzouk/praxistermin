import { Injectable } from '@nestjs/common';
import { and, eq, gte, inArray, lte, ne, sql } from 'drizzle-orm';
import { DateTime } from 'luxon';
import { unprocessable } from '../common/http/problem.js';
import type { Tx } from '../database/db.service.js';
import * as s from '../database/schema.js';
import { computeSlots, Period, PRACTICE_TZ, Slot, SlotQuery } from './slot-engine.js';

export interface SlotRequest {
  practiceId: string;
  appointmentTypeId: string;
  practitionerId?: string;
  from: string; // yyyy-MM-dd
  to: string;
  /** Online booking applies online-only rules (bookable flag, lead time, horizon, online practitioners). */
  online: boolean;
  ignoreAppointmentId?: string;
  now?: Date;
  limit?: number;
}

export type LoadedType = Awaited<ReturnType<SchedulingService['loadType']>>;

/** Loads everything the pure slot engine needs from the database, inside the caller's RLS transaction. */
@Injectable()
export class SchedulingService {
  async loadType(tx: Tx, typeId: string) {
    const [type] = await tx.select().from(s.appointmentTypes).where(eq(s.appointmentTypes.id, typeId));
    if (!type || !type.isActive) throw unprocessable('type_unavailable', 'Diese Terminart ist nicht verfügbar.');
    const [rule] = await tx.select().from(s.bookingRules).where(eq(s.bookingRules.appointmentTypeId, typeId));
    const quotas = await tx.select().from(s.dailyQuotas).where(eq(s.dailyQuotas.appointmentTypeId, typeId));
    const links = await tx.select().from(s.appointmentTypePractitioners).where(eq(s.appointmentTypePractitioners.appointmentTypeId, typeId));
    return {
      type,
      rule: rule ?? { onlineBookable: false, allowNewPatients: true, allowExistingPatients: true, minLeadMinutes: 0, maxDaysAhead: 60, cancelDeadlineHours: 24, bufferMinutes: 0 },
      quotas,
      practitionerIds: links.map((l) => l.practitionerId),
    };
  }

  async buildQuery(tx: Tx, req: SlotRequest, loaded?: LoadedType): Promise<SlotQuery> {
    const t = loaded ?? (await this.loadType(tx, req.appointmentTypeId));
    if (req.online && !t.rule.onlineBookable) throw unprocessable('not_online_bookable', 'Diese Terminart kann nicht online gebucht werden.');
    const [practice] = await tx.select().from(s.practices).where(eq(s.practices.id, req.practiceId));

    let ids = t.practitionerIds;
    if (req.practitionerId) ids = ids.filter((i) => i === req.practitionerId);
    const pracs = ids.length
      ? await tx.select().from(s.practitioners).where(and(inArray(s.practitioners.id, ids), eq(s.practitioners.isActive, true)))
      : [];
    const usable = pracs.filter((p) => !req.online || p.acceptsOnline);
    const pIds = usable.map((p) => p.id);

    const rangeStart = DateTime.fromISO(req.from, { zone: PRACTICE_TZ }).startOf('day').toJSDate();
    const rangeEnd = DateTime.fromISO(req.to, { zone: PRACTICE_TZ }).endOf('day').toJSDate();
    const range = sql`tstzrange(${rangeStart.toISOString()}::timestamptz, ${rangeEnd.toISOString()}::timestamptz)`;

    const windows = pIds.length ? await tx.select().from(s.workingHours).where(inArray(s.workingHours.practitionerId, pIds)) : [];
    const absences = pIds.length
      ? await tx.select().from(s.absences).where(and(inArray(s.absences.practitionerId, pIds), lte(s.absences.startsAt, rangeEnd), gte(s.absences.endsAt, rangeStart)))
      : [];
    const rooms = t.type.roomKind ? await tx.select().from(s.rooms).where(and(eq(s.rooms.kind, t.type.roomKind), eq(s.rooms.isActive, true))) : [];
    const devices = t.type.deviceKind ? await tx.select().from(s.devices).where(and(eq(s.devices.kind, t.type.deviceKind), eq(s.devices.isActive, true))) : [];
    const resourceIds = [...pIds, ...rooms.map((r) => r.id), ...devices.map((d) => d.id)];
    const busyRows = resourceIds.length
      ? await tx
          .select({ resourceId: s.appointmentResources.resourceId, lo: sql<string>`lower(${s.appointmentResources.period})`, hi: sql<string>`upper(${s.appointmentResources.period})` })
          .from(s.appointmentResources)
          .where(and(
            inArray(s.appointmentResources.resourceId, resourceIds),
            eq(s.appointmentResources.active, true),
            sql`${s.appointmentResources.period} && ${range}`,
            req.ignoreAppointmentId ? sql`${s.appointmentResources.appointmentId} is distinct from ${req.ignoreAppointmentId}` : undefined,
          ))
      : [];
    const busy = new Map<string, Period[]>();
    for (const b of busyRows) {
      const list = busy.get(b.resourceId) ?? [];
      list.push({ start: new Date(b.lo), end: new Date(b.hi) });
      busy.set(b.resourceId, list);
    }

    const holidays = await tx
      .select({ date: s.publicHolidays.date })
      .from(s.publicHolidays)
      .innerJoin(s.holidayCalendars, eq(s.holidayCalendars.id, s.publicHolidays.calendarId))
      .where(and(eq(s.holidayCalendars.state, practice.state), gte(s.publicHolidays.date, req.from), lte(s.publicHolidays.date, req.to)));

    const quotaLeft = await this.quotaLeft(tx, t, req.from, req.to, req.ignoreAppointmentId);
    const resourceLocation = new Map<string, string>();
    for (const r of [...rooms, ...devices]) resourceLocation.set(r.id, r.locationId);

    return {
      fromDate: req.from,
      toDate: req.to,
      durationMinutes: t.type.durationMinutes,
      bufferMinutes: t.rule.bufferMinutes,
      stepMinutes: practice.slotStepMinutes,
      practitioners: usable.map((p) => ({
        id: p.id,
        windows: windows.filter((w) => w.practitionerId === p.id),
        absences: absences.filter((a) => a.practitionerId === p.id).map((a) => ({ start: a.startsAt, end: a.endsAt })),
      })),
      holidays: new Set(holidays.map((h) => h.date)),
      busy,
      roomIds: t.type.roomKind ? rooms.map((r) => r.id) : null,
      deviceIds: t.type.deviceKind ? devices.map((d) => d.id) : null,
      resourceLocation,
      now: req.now ?? new Date(),
      minLeadMinutes: req.online ? t.rule.minLeadMinutes : 0,
      maxDaysAhead: req.online ? t.rule.maxDaysAhead : 400,
      quotaLeft,
      limit: req.limit,
    };
  }

  /** Remaining daily quota per date for this type (weekday-specific quota wins over the general one). */
  async quotaLeft(tx: Tx, t: LoadedType, from: string, to: string, ignoreId?: string): Promise<Map<string, number>> {
    const left = new Map<string, number>();
    if (!t.quotas.length) return left;
    const rows = await tx
      .select({ day: sql<string>`to_char(${s.appointments.startsAt} at time zone 'Europe/Berlin', 'YYYY-MM-DD')`, n: sql<number>`count(*)::int` })
      .from(s.appointments)
      .where(and(
        eq(s.appointments.appointmentTypeId, t.type.id),
        sql`${s.appointments.status} not in ('cancelled')`,
        sql`(${s.appointments.startsAt} at time zone 'Europe/Berlin')::date between ${from}::date and ${to}::date`,
        ignoreId ? ne(s.appointments.id, ignoreId) : undefined,
      ))
      .groupBy(sql`1`);
    const used = new Map(rows.map((r) => [r.day, r.n]));
    for (let d = DateTime.fromISO(from); d <= DateTime.fromISO(to); d = d.plus({ days: 1 })) {
      const date = d.toISODate()!;
      const q = t.quotas.find((x) => x.weekday === d.weekday) ?? t.quotas.find((x) => x.weekday === null);
      if (q) left.set(date, q.maxPerDay - (used.get(date) ?? 0));
    }
    return left;
  }

  async findSlots(tx: Tx, req: SlotRequest): Promise<Slot[]> {
    return computeSlots(await this.buildQuery(tx, req));
  }
}
