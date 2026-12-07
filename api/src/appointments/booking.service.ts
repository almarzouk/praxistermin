import { HttpStatus, Injectable } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { DateTime } from 'luxon';
import { hashToken, newToken } from '../common/crypto.js';
import { conflict, Problem, unprocessable } from '../common/http/problem.js';
import { env } from '../config/env.js';
import type { Tx } from '../database/db.service.js';
import * as s from '../database/schema.js';
import { computeSlots, PRACTICE_TZ, Slot, toRange } from '../scheduling/slot-engine.js';
import { SchedulingService } from '../scheduling/scheduling.service.js';

type Status = (typeof s.appointmentStatusEnum.enumValues)[number];
type Source = (typeof s.bookingSourceEnum.enumValues)[number];
export type Appointment = typeof s.appointments.$inferSelect;

export interface BookInput {
  practiceId: string;
  appointmentTypeId: string;
  practitionerId: string;
  start: string;
  patientId: string;
  source: Source;
  status: Status;
  online: boolean;
  createdBy?: string | null;
  orgNote?: string | null;
  seriesId?: string | null;
  isNewPatient?: boolean;
  now?: Date;
}

/** Allowed status changes. Anything else is rejected by the backend. */
export const TRANSITIONS: Record<Status, Status[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['arrived', 'no_show', 'cancelled'],
  arrived: ['in_room', 'no_show', 'confirmed'],
  in_room: ['done'],
  done: [],
  no_show: ['confirmed'],
  cancelled: [],
};

/**
 * The one place where appointments are created, moved, cancelled and change status.
 * Staff screens, the public booking page, the waitlist and recall all go through here,
 * so the booking rules are checked the same way for every channel.
 */
@Injectable()
export class BookingService {
  constructor(private readonly scheduling: SchedulingService) {}

  private async validateSlot(tx: Tx, input: BookInput, ignoreAppointmentId?: string): Promise<Slot> {
    const loaded = await this.scheduling.loadType(tx, input.appointmentTypeId);
    const date = DateTime.fromISO(input.start, { zone: PRACTICE_TZ }).toISODate();
    if (!date) throw unprocessable('invalid_start', 'Ungültige Startzeit.');

    const [patient] = await tx.select().from(s.patients).where(eq(s.patients.id, input.patientId));
    if (!patient || patient.anonymizedAt) throw unprocessable('patient_unavailable', 'Patient nicht gefunden.');
    if (!loaded.type.insuranceTypes.includes(patient.insuranceType)) {
      throw unprocessable('insurance_not_accepted', 'Diese Terminart ist für Ihre Versicherungsart nicht verfügbar.');
    }
    if (input.isNewPatient !== undefined) {
      if (input.isNewPatient && !loaded.rule.allowNewPatients) throw unprocessable('new_patients_not_allowed', 'Diese Terminart ist nur für bestehende Patientinnen und Patienten.');
      if (!input.isNewPatient && !loaded.rule.allowExistingPatients) throw unprocessable('existing_patients_not_allowed', 'Diese Terminart ist nur für neue Patientinnen und Patienten.');
    }

    // Serialise bookings of the same type on the same day so the daily quota cannot be exceeded by a race.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${input.appointmentTypeId + date}))`);
    const q = await this.scheduling.buildQuery(
      tx,
      { practiceId: input.practiceId, appointmentTypeId: input.appointmentTypeId, practitionerId: input.practitionerId, from: date, to: date, online: input.online, ignoreAppointmentId, now: input.now },
      loaded,
    );
    const startMs = DateTime.fromISO(input.start).toMillis();
    const slot = computeSlots(q).find((x) => x.practitionerId === input.practitionerId && DateTime.fromISO(x.start).toMillis() === startMs);
    if (!slot) throw conflict('slot_unavailable', 'Dieser Termin ist nicht mehr verfügbar. Bitte wählen Sie eine andere Zeit.');
    return slot;
  }

  private async occupy(tx: Tx, practiceId: string, appointmentId: string, slot: Slot) {
    const period = toRange(slot.start, slot.end);
    const rows: (typeof s.appointmentResources.$inferInsert)[] = [{ practiceId, appointmentId, resourceKind: 'practitioner', resourceId: slot.practitionerId, period }];
    if (slot.roomId) rows.push({ practiceId, appointmentId, resourceKind: 'room', resourceId: slot.roomId, period });
    if (slot.deviceId) rows.push({ practiceId, appointmentId, resourceKind: 'device', resourceId: slot.deviceId, period });
    // The EXCLUDE constraint rejects an overlap even if two requests passed validation at the same moment.
    await tx.insert(s.appointmentResources).values(rows);
  }

  async book(tx: Tx, input: BookInput): Promise<Appointment> {
    const slot = await this.validateSlot(tx, input);
    const [patient] = await tx.select({ insuranceType: s.patients.insuranceType }).from(s.patients).where(eq(s.patients.id, input.patientId));
    const [a] = await tx
      .insert(s.appointments)
      .values({
        practiceId: input.practiceId,
        locationId: slot.locationId,
        appointmentTypeId: input.appointmentTypeId,
        practitionerId: slot.practitionerId,
        roomId: slot.roomId,
        deviceId: slot.deviceId,
        patientId: input.patientId,
        seriesId: input.seriesId ?? null,
        startsAt: new Date(slot.start),
        endsAt: new Date(slot.end),
        status: input.status,
        source: input.source,
        insuranceType: patient.insuranceType,
        orgNote: input.orgNote ?? null,
        createdBy: input.createdBy ?? null,
      })
      .returning();
    await this.occupy(tx, input.practiceId, a.id, slot);
    await tx.insert(s.appointmentStatusEvents).values({ practiceId: input.practiceId, appointmentId: a.id, toStatus: input.status, actorUserId: input.createdBy ?? null, note: `source:${input.source}` });
    return a;
  }

  async move(tx: Tx, a: Appointment, start: string, practitionerId: string, actor: string | null, online = false): Promise<Appointment> {
    if (!['pending', 'confirmed'].includes(a.status)) throw unprocessable('not_movable', 'Dieser Termin kann nicht mehr verschoben werden.');
    if (!a.patientId) throw unprocessable('not_movable', 'Dieser Termin kann nicht verschoben werden.');
    await tx.update(s.appointmentResources).set({ active: false }).where(eq(s.appointmentResources.appointmentId, a.id));
    const slot = await this.validateSlot(
      tx,
      { practiceId: a.practiceId, appointmentTypeId: a.appointmentTypeId, practitionerId, start, patientId: a.patientId, source: a.source, status: a.status, online },
      a.id,
    );
    await tx.delete(s.appointmentResources).where(eq(s.appointmentResources.appointmentId, a.id));
    const [updated] = await tx
      .update(s.appointments)
      .set({ startsAt: new Date(slot.start), endsAt: new Date(slot.end), practitionerId: slot.practitionerId, roomId: slot.roomId, deviceId: slot.deviceId, locationId: slot.locationId, reminderSentAt: null, updatedAt: new Date() })
      .where(eq(s.appointments.id, a.id))
      .returning();
    await this.occupy(tx, a.practiceId, a.id, slot);
    await tx.insert(s.appointmentStatusEvents).values({
      practiceId: a.practiceId, appointmentId: a.id, fromStatus: a.status, toStatus: a.status, actorUserId: actor,
      note: `moved from ${a.startsAt.toISOString()}`,
    });
    return updated;
  }

  async transition(tx: Tx, a: Appointment, to: Status, actor: string | null, note?: string): Promise<Appointment> {
    if (a.status === to) return a;
    if (!TRANSITIONS[a.status].includes(to)) {
      throw new Problem(HttpStatus.UNPROCESSABLE_ENTITY, 'invalid_transition', `Statuswechsel von ${a.status} nach ${to} ist nicht erlaubt.`);
    }
    const patch: Partial<Appointment> = { status: to, updatedAt: new Date() };
    if (to === 'cancelled') {
      patch.cancelledAt = new Date();
      patch.cancelReason = note ?? null;
      await tx.update(s.appointmentResources).set({ active: false }).where(eq(s.appointmentResources.appointmentId, a.id));
    }
    if (to === 'done' && a.patientId) await tx.update(s.patients).set({ lastVisitAt: a.startsAt }).where(eq(s.patients.id, a.patientId));
    const [updated] = await tx.update(s.appointments).set(patch).where(eq(s.appointments.id, a.id)).returning();
    await tx.insert(s.appointmentStatusEvents).values({ practiceId: a.practiceId, appointmentId: a.id, fromStatus: a.status, toStatus: to, actorUserId: actor, note: note ?? null });
    return updated;
  }

  /** Personal link for the patient. Only the hash is stored. */
  async createToken(tx: Tx, a: Appointment, purpose: 'confirm' | 'manage'): Promise<string> {
    const token = newToken();
    const expiresAt = purpose === 'confirm' ? new Date(Date.now() + 2 * 3600_000) : new Date(a.endsAt.getTime() + 7 * 86_400_000);
    await tx.insert(s.bookingTokens).values({ practiceId: a.practiceId, appointmentId: a.id, purpose, tokenHash: hashToken(token), expiresAt });
    return token;
  }

  async findByToken(tx: Tx, token: string, purpose: 'confirm' | 'manage') {
    const [row] = await tx
      .select()
      .from(s.bookingTokens)
      .where(and(eq(s.bookingTokens.tokenHash, hashToken(token)), eq(s.bookingTokens.purpose, purpose)));
    if (!row || row.expiresAt < new Date() || (purpose === 'confirm' && row.usedAt)) return null;
    const [a] = await tx.select().from(s.appointments).where(eq(s.appointments.id, row.appointmentId));
    return a ? { token: row, appointment: a } : null;
  }

  static manageLink(slug: string, token: string) {
    return `${env().appOrigin}/p/${slug}/termin/${token}`;
  }
}
