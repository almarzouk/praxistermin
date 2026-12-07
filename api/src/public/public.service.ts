import { HttpStatus, Injectable } from '@nestjs/common';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import ical from 'ical-generator';
import { DateTime } from 'luxon';
import { AuditService } from '../common/audit.service.js';
import { hashToken } from '../common/crypto.js';
import { EventBus } from '../common/event-bus.js';
import { notFound, Problem, unprocessable } from '../common/http/problem.js';
import { env } from '../config/env.js';
import { DbService, Tx } from '../database/db.service.js';
import * as s from '../database/schema.js';
import { Appointment, BookingService } from '../appointments/booking.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { setConsent } from '../patients/consent.helper.js';
import { PatientsService } from '../patients/patients.service.js';
import { RecallService } from '../recall/recall.service.js';
import { berlinDate, PRACTICE_TZ } from '../scheduling/slot-engine.js';
import { SchedulingService } from '../scheduling/scheduling.service.js';
import { JobsService } from '../jobs/jobs.service.js';
import { checkInCode, WaitingRoomService } from '../waiting-room/waiting-room.service.js';
import type * as d from './public.dto.js';

const tokenInvalid = () => new Problem(HttpStatus.NOT_FOUND, 'link_invalid', 'Dieser Link ist ungültig oder abgelaufen.');

/**
 * Everything a patient can do without an account. Practices are addressed by slug; all reads and
 * writes then run in that practice's RLS scope. Personal links carry a random token whose hash is stored.
 */
@Injectable()
export class PublicService {
  constructor(
    private readonly dbs: DbService,
    private readonly booking: BookingService,
    private readonly scheduling: SchedulingService,
    private readonly notifications: NotificationsService,
    private readonly recall: RecallService,
    private readonly waitingRoom: WaitingRoomService,
    private readonly jobs: JobsService,
    private readonly bus: EventBus,
    private readonly audit: AuditService,
  ) {}

  private async practice(slug: string) {
    const [p] = await this.dbs.db.select().from(s.practices).where(eq(s.practices.slug, slug));
    if (!p) throw notFound('practice');
    return p;
  }

  /** In the demo the message is shown on screen instead of being e-mailed. */
  private demo(msg: { subject: string; body: string } | null) {
    return env().mailTransport === 'outbox' && msg ? { subject: msg.subject, body: msg.body } : undefined;
  }

  listPractices() {
    return this.dbs.db
      .select({ slug: s.practices.slug, name: s.practices.name, specialty: s.practices.specialty, city: s.practices.city, street: s.practices.street, zip: s.practices.zip })
      .from(s.practices)
      .where(eq(s.practices.bookingEnabled, true))
      .orderBy(asc(s.practices.name));
  }

  async practiceInfo(slug: string) {
    const p = await this.practice(slug);
    return this.dbs.tenant(p.id, async (tx) => {
      const types = await tx
        .select({
          id: s.appointmentTypes.id, name: s.appointmentTypes.name, nameEn: s.appointmentTypes.nameEn, description: s.appointmentTypes.description,
          category: s.appointmentTypes.category, durationMinutes: s.appointmentTypes.durationMinutes, insuranceTypes: s.appointmentTypes.insuranceTypes,
          allowNewPatients: s.bookingRules.allowNewPatients, allowExistingPatients: s.bookingRules.allowExistingPatients,
          minLeadMinutes: s.bookingRules.minLeadMinutes, maxDaysAhead: s.bookingRules.maxDaysAhead, cancelDeadlineHours: s.bookingRules.cancelDeadlineHours,
        })
        .from(s.appointmentTypes)
        .innerJoin(s.bookingRules, eq(s.bookingRules.appointmentTypeId, s.appointmentTypes.id))
        .where(and(eq(s.appointmentTypes.isActive, true), eq(s.bookingRules.onlineBookable, true)))
        .orderBy(asc(s.appointmentTypes.name));
      const links = await tx.select().from(s.appointmentTypePractitioners);
      const practitioners = await tx
        .select({ id: s.practitioners.id, title: s.practitioners.title, firstName: s.practitioners.firstName, lastName: s.practitioners.lastName, specialty: s.practitioners.specialty, color: s.practitioners.color, locationId: s.practitioners.locationId })
        .from(s.practitioners)
        .where(and(eq(s.practitioners.isActive, true), eq(s.practitioners.acceptsOnline, true)))
        .orderBy(asc(s.practitioners.lastName));
      const locations = await tx.select({ id: s.locations.id, name: s.locations.name, street: s.locations.street, zip: s.locations.zip, city: s.locations.city, phone: s.locations.phone }).from(s.locations);
      const consentTexts = await tx.select({ id: s.consentTexts.id, purpose: s.consentTexts.purpose, channel: s.consentTexts.channel, version: s.consentTexts.version, body: s.consentTexts.body, bodyEn: s.consentTexts.bodyEn }).from(s.consentTexts).where(eq(s.consentTexts.isCurrent, true));
      return {
        practice: { slug: p.slug, name: p.name, specialty: p.specialty, street: p.street, zip: p.zip, city: p.city, phone: p.phone, email: p.email, website: p.website },
        locations,
        appointmentTypes: types.map((t) => ({ ...t, practitionerIds: links.filter((l) => l.appointmentTypeId === t.id).map((l) => l.practitionerId) })),
        practitioners,
        consentTexts,
      };
    });
  }

  async slots(slug: string, q: d.PublicSlotsQuery) {
    const p = await this.practice(slug);
    const maxTo = DateTime.fromISO(q.from).plus({ days: 31 }).toISODate()!;
    return this.dbs.tenant(p.id, (tx) =>
      this.scheduling.findSlots(tx, { practiceId: p.id, appointmentTypeId: q.appointmentTypeId, practitionerId: q.practitionerId, from: q.from, to: q.to < maxTo ? q.to : maxTo, online: true, limit: 500 }),
    );
  }

  /** Finds the patient by name + birth date + e-mail, or creates a new record. The caller never learns which. */
  private async resolvePatient(tx: Tx, practiceId: string, pi: d.PatientInput) {
    const [match] = await tx
      .select({ id: s.patients.id })
      .from(s.patients)
      .innerJoin(s.patientContacts, and(eq(s.patientContacts.patientId, s.patients.id), eq(s.patientContacts.kind, 'email')))
      .where(and(
        sql`lower(${s.patients.firstName}) = lower(${pi.firstName.trim()})`,
        sql`lower(${s.patients.lastName}) = lower(${pi.lastName.trim()})`,
        eq(s.patients.birthDate, pi.birthDate),
        sql`lower(${s.patientContacts.value}) = lower(${pi.email.trim()})`,
        isNull(s.patients.anonymizedAt),
        isNull(s.patients.mergedIntoId),
      ))
      .limit(1);
    if (match) {
      if (pi.mobile) {
        const [m] = await tx.select().from(s.patientContacts).where(and(eq(s.patientContacts.patientId, match.id), eq(s.patientContacts.kind, 'mobile')));
        if (!m) await tx.insert(s.patientContacts).values({ practiceId, patientId: match.id, kind: 'mobile', value: pi.mobile });
      }
      return match.id;
    }
    const [created] = await tx
      .insert(s.patients)
      .values({ practiceId, patientNumber: await PatientsService.nextPatientNumber(tx), firstName: pi.firstName.trim(), lastName: pi.lastName.trim(), birthDate: pi.birthDate, insuranceType: pi.insuranceType })
      .returning();
    await tx.insert(s.patientContacts).values({ practiceId, patientId: created.id, kind: 'email', value: pi.email.trim() });
    if (pi.mobile) await tx.insert(s.patientContacts).values({ practiceId, patientId: created.id, kind: 'mobile', value: pi.mobile });
    return created.id;
  }

  async book(slug: string, dto: d.PublicBookingDto, ip?: string) {
    if (dto.website) return { status: 'pending_confirmation' }; // bot: pretend success
    if (dto.consents.reminderSms && !dto.patient.mobile) throw unprocessable('mobile_required', 'Für SMS-Erinnerungen wird eine Mobilnummer benötigt.');
    const p = await this.practice(slug);
    if (!p.bookingEnabled) throw unprocessable('booking_disabled', 'Online-Buchung ist derzeit nicht möglich.');
    const { msg, nid } = await this.dbs.tenant(p.id, async (tx) => {
      const patientId = await this.resolvePatient(tx, p.id, dto.patient);
      const a = await this.booking.book(tx, {
        practiceId: p.id, appointmentTypeId: dto.appointmentTypeId, practitionerId: dto.practitionerId, start: dto.start,
        patientId, source: 'online', status: 'pending', online: true, isNewPatient: dto.isNewPatient,
      });
      if (dto.consents.reminderEmail) await setConsent(tx, p.id, patientId, 'reminder', 'email', true, 'online');
      if (dto.consents.reminderSms) await setConsent(tx, p.id, patientId, 'reminder', 'sms', true, 'online');
      if (dto.consents.recallEmail) await setConsent(tx, p.id, patientId, 'recall', 'email', true, 'online');
      const token = await this.booking.createToken(tx, a, 'confirm');
      const n = await this.notifications.queue(tx, { practiceId: p.id, patientId, appointmentId: a.id, kind: 'confirm_request', channel: 'email', link: `${env().appOrigin}/p/${slug}/bestaetigen/${token}`, when: a.startsAt });
      await this.audit.log(tx, { practiceId: p.id, action: 'booking.requested', entityType: 'appointment', entityId: a.id, metadata: { ip } });
      return { msg: n, nid: n?.id };
    });
    await this.notifications.dispatch(p.id, [nid]);
    return { status: 'pending_confirmation', demoMessage: this.demo(msg) };
  }

  async confirm(slug: string, token: string) {
    const p = await this.practice(slug);
    const { a, manageToken, msg } = await this.dbs.tenant(p.id, async (tx) => {
      const found = await this.booking.findByToken(tx, token, 'confirm');
      if (!found) throw tokenInvalid();
      if (found.appointment.status !== 'pending') throw unprocessable('already_confirmed', 'Dieser Termin wurde bereits bestätigt oder abgesagt.');
      await tx.update(s.bookingTokens).set({ usedAt: new Date() }).where(eq(s.bookingTokens.id, found.token.id));
      const a = await this.booking.transition(tx, found.appointment, 'confirmed', null, 'E-Mail bestätigt');
      const manageToken = await this.booking.createToken(tx, a, 'manage');
      const msg = await this.notifications.queue(tx, { practiceId: p.id, patientId: a.patientId!, appointmentId: a.id, kind: 'booking_confirmation', channel: 'email', link: BookingService.manageLink(slug, manageToken), when: a.startsAt });
      await this.audit.log(tx, { practiceId: p.id, action: 'booking.confirmed', entityType: 'appointment', entityId: a.id });
      return { a, manageToken, msg };
    });
    await this.notifications.dispatch(p.id, [msg?.id]);
    return { status: a.status, manageToken, startsAt: a.startsAt, demoMessage: this.demo(msg) };
  }

  private async manage(slug: string, token: string) {
    const p = await this.practice(slug);
    const found = await this.dbs.tenant(p.id, (tx) => this.booking.findByToken(tx, token, 'manage'));
    if (!found) throw tokenInvalid();
    return { p, a: found.appointment };
  }

  async view(slug: string, token: string) {
    const { p, a } = await this.manage(slug, token);
    return this.dbs.tenant(p.id, async (tx) => {
      const [type] = await tx.select().from(s.appointmentTypes).where(eq(s.appointmentTypes.id, a.appointmentTypeId));
      const [rule] = await tx.select().from(s.bookingRules).where(eq(s.bookingRules.appointmentTypeId, a.appointmentTypeId));
      const [doc] = await tx.select().from(s.practitioners).where(eq(s.practitioners.id, a.practitionerId));
      const [loc] = await tx.select().from(s.locations).where(eq(s.locations.id, a.locationId));
      const consents = a.patientId
        ? await tx.select({ purpose: s.consents.purpose, channel: s.consents.channel }).from(s.consents).where(and(eq(s.consents.patientId, a.patientId), isNull(s.consents.withdrawnAt)))
        : [];
      const [queue] = await tx.select({ callNumber: s.queueEntries.callNumber, status: s.queueEntries.status }).from(s.queueEntries).where(eq(s.queueEntries.appointmentId, a.id));
      const deadline = new Date(a.startsAt.getTime() - (rule?.cancelDeadlineHours ?? 24) * 3600_000);
      const open = ['pending', 'confirmed'].includes(a.status) && a.startsAt > new Date();
      return {
        status: a.status,
        startsAt: a.startsAt,
        endsAt: a.endsAt,
        appointmentType: { id: type.id, name: type.name, nameEn: type.nameEn, durationMinutes: type.durationMinutes },
        practitioner: { id: doc.id, name: `${doc.title} ${doc.firstName} ${doc.lastName}`.trim() },
        location: { name: loc.name, street: loc.street, zip: loc.zip, city: loc.city },
        practice: { name: p.name, phone: p.phone },
        cancelDeadline: deadline,
        canCancel: open && new Date() < deadline,
        canReschedule: open && new Date() < deadline,
        canCheckIn: a.status === 'confirmed' && berlinDate(a.startsAt) === berlinDate(),
        consents,
        queue: queue ?? null,
      };
    });
  }

  async cancelByPatient(slug: string, token: string, reason?: string) {
    const { p, a } = await this.manage(slug, token);
    const res = await this.dbs.tenant(p.id, async (tx) => {
      const [rule] = await tx.select().from(s.bookingRules).where(eq(s.bookingRules.appointmentTypeId, a.appointmentTypeId));
      if (new Date() > new Date(a.startsAt.getTime() - (rule?.cancelDeadlineHours ?? 24) * 3600_000)) {
        throw unprocessable('cancel_deadline_passed', `Eine Online-Absage ist nur bis ${rule?.cancelDeadlineHours ?? 24} Stunden vorher möglich. Bitte rufen Sie uns an: ${p.phone}`);
      }
      const updated = await this.booking.transition(tx, a, 'cancelled', null, reason ? `Patient: ${reason}` : 'Patient (online)');
      const msg = await this.notifications.queue(tx, { practiceId: p.id, patientId: a.patientId!, appointmentId: a.id, kind: 'cancellation', channel: 'email', link: `${env().appOrigin}/p/${slug}/buchen`, when: a.startsAt });
      await this.audit.log(tx, { practiceId: p.id, action: 'booking.cancelled_by_patient', entityType: 'appointment', entityId: a.id });
      return { updated, msg };
    });
    await this.notifications.dispatch(p.id, [res.msg?.id]);
    await this.jobs.send('waitlist.offer', { practiceId: p.id, appointmentId: a.id });
    return { status: res.updated.status, demoMessage: this.demo(res.msg) };
  }

  async rescheduleSlots(slug: string, token: string, from: string, to: string) {
    const { p, a } = await this.manage(slug, token);
    return this.dbs.tenant(p.id, (tx) =>
      this.scheduling.findSlots(tx, { practiceId: p.id, appointmentTypeId: a.appointmentTypeId, from, to, online: true, ignoreAppointmentId: a.id, limit: 400 }),
    );
  }

  async reschedule(slug: string, token: string, dto: d.RescheduleDto) {
    const { p, a } = await this.manage(slug, token);
    const res = await this.dbs.tenant(p.id, async (tx) => {
      const [rule] = await tx.select().from(s.bookingRules).where(eq(s.bookingRules.appointmentTypeId, a.appointmentTypeId));
      if (new Date() > new Date(a.startsAt.getTime() - (rule?.cancelDeadlineHours ?? 24) * 3600_000)) {
        throw unprocessable('cancel_deadline_passed', `Eine Online-Verschiebung ist nur bis ${rule?.cancelDeadlineHours ?? 24} Stunden vorher möglich.`);
      }
      const updated = await this.booking.move(tx, a, dto.start, dto.practitionerId, null, true);
      const msg = await this.notifications.queue(tx, { practiceId: p.id, patientId: a.patientId!, appointmentId: a.id, kind: 'change', channel: 'email', link: BookingService.manageLink(slug, token), when: updated.startsAt });
      await this.audit.log(tx, { practiceId: p.id, action: 'booking.rescheduled_by_patient', entityType: 'appointment', entityId: a.id });
      return { updated, msg };
    });
    await this.notifications.dispatch(p.id, [res.msg?.id]);
    await this.jobs.send('waitlist.offer', { practiceId: p.id, appointmentId: a.id }).catch(() => undefined);
    return { startsAt: res.updated.startsAt, demoMessage: this.demo(res.msg) };
  }

  async ics(slug: string, token: string) {
    const { p, a } = await this.manage(slug, token);
    const { location } = await this.view(slug, token);
    const cal = ical({ name: p.name, timezone: PRACTICE_TZ });
    cal.createEvent({
      start: a.startsAt,
      end: a.endsAt,
      summary: `Termin – ${p.name}`, // deliberately without the appointment type
      location: `${location.street}, ${location.zip} ${location.city}`,
      description: `Termin verwalten: ${BookingService.manageLink(slug, token)}`,
    });
    return cal.toString();
  }

  async changeConsent(slug: string, token: string, dto: d.PublicConsentDto) {
    const { p, a } = await this.manage(slug, token);
    if (!a.patientId) throw tokenInvalid();
    await this.dbs.tenant(p.id, async (tx) => {
      await setConsent(tx, p.id, a.patientId!, dto.purpose, dto.channel, dto.granted, 'link');
      await this.audit.log(tx, { practiceId: p.id, action: dto.granted ? 'consent.granted' : 'consent.withdrawn', entityType: 'patient', entityId: a.patientId, metadata: { ...dto, source: 'link' } });
    });
    return { ok: true };
  }

  async selfCheckIn(slug: string, token: string, code: string) {
    const { p, a } = await this.manage(slug, token);
    if (code !== checkInCode(a.locationId)) throw unprocessable('wrong_code', 'Der Code ist nicht korrekt. Bitte scannen Sie den QR-Code am Empfang.');
    const q = await this.dbs.tenant(p.id, async (tx) => {
      const q = await this.waitingRoom.checkIn(tx, a, 'qr', null);
      await this.audit.log(tx, { practiceId: p.id, action: 'appointment.checked_in', entityType: 'appointment', entityId: a.id, metadata: { method: 'qr' } });
      return q;
    });
    this.bus.emit({ practiceId: p.id, locationId: q.locationId, type: 'queue.changed' });
    return { callNumber: q.callNumber };
  }

  // ----- waitlist -----
  async joinWaitlist(slug: string, dto: d.PublicWaitlistDto) {
    if (dto.website) return { status: 'received' };
    if (dto.latestDate < dto.earliestDate) throw unprocessable('invalid_period', 'Das Enddatum muss nach dem Startdatum liegen.');
    const p = await this.practice(slug);
    await this.dbs.tenant(p.id, async (tx) => {
      const [rule] = await tx.select().from(s.bookingRules).where(eq(s.bookingRules.appointmentTypeId, dto.appointmentTypeId));
      if (!rule?.onlineBookable) throw unprocessable('not_online_bookable', 'Diese Terminart kann nicht online gewählt werden.');
      const patientId = await this.resolvePatient(tx, p.id, dto.patient);
      const [e] = await tx.insert(s.waitlistEntries).values({ practiceId: p.id, patientId, appointmentTypeId: dto.appointmentTypeId, practitionerId: dto.practitionerId ?? null, earliestDate: dto.earliestDate, latestDate: dto.latestDate }).returning();
      await this.audit.log(tx, { practiceId: p.id, action: 'waitlist.joined', entityType: 'waitlist_entry', entityId: e.id });
    });
    return { status: 'received' };
  }

  private async offerEntry(tx: Tx, token: string) {
    const [e] = await tx.select().from(s.waitlistEntries).where(eq(s.waitlistEntries.offerTokenHash, hashToken(token)));
    if (!e || e.status !== 'offered' || !e.offerExpiresAt || e.offerExpiresAt < new Date()) throw tokenInvalid();
    return e;
  }

  async viewOffer(slug: string, token: string) {
    const p = await this.practice(slug);
    return this.dbs.tenant(p.id, async (tx) => {
      const e = await this.offerEntry(tx, token);
      const [type] = await tx.select().from(s.appointmentTypes).where(eq(s.appointmentTypes.id, e.appointmentTypeId));
      const [doc] = await tx.select().from(s.practitioners).where(eq(s.practitioners.id, e.offerPractitionerId!));
      return { startsAt: e.offerStartsAt, expiresAt: e.offerExpiresAt, appointmentType: { name: type.name, nameEn: type.nameEn, durationMinutes: type.durationMinutes }, practitioner: `${doc.title} ${doc.firstName} ${doc.lastName}`.trim(), practice: p.name };
    });
  }

  async acceptOffer(slug: string, token: string) {
    const p = await this.practice(slug);
    const res = await this.dbs.tenant(p.id, async (tx) => {
      const e = await this.offerEntry(tx, token);
      const a = await this.booking.book(tx, { practiceId: p.id, appointmentTypeId: e.appointmentTypeId, practitionerId: e.offerPractitionerId!, start: e.offerStartsAt!.toISOString(), patientId: e.patientId, source: 'waitlist', status: 'confirmed', online: false });
      await tx.update(s.waitlistEntries).set({ status: 'booked', bookedAppointmentId: a.id, offerTokenHash: null }).where(eq(s.waitlistEntries.id, e.id));
      const manageToken = await this.booking.createToken(tx, a, 'manage');
      const msg = await this.notifications.queue(tx, { practiceId: p.id, patientId: e.patientId, appointmentId: a.id, kind: 'booking_confirmation', channel: 'email', link: BookingService.manageLink(slug, manageToken), when: a.startsAt });
      await this.audit.log(tx, { practiceId: p.id, action: 'waitlist.accepted', entityType: 'appointment', entityId: a.id });
      return { a, manageToken, msg };
    });
    await this.notifications.dispatch(p.id, [res.msg?.id]);
    return { startsAt: res.a.startsAt, manageToken: res.manageToken, demoMessage: this.demo(res.msg) };
  }

  // ----- recall links -----
  private async recallTarget(tx: Tx, token: string) {
    const found = await this.recall.findTarget(tx, token);
    if (!found) throw tokenInvalid();
    return found;
  }

  async viewRecall(slug: string, token: string) {
    const p = await this.practice(slug);
    return this.dbs.tenant(p.id, async (tx) => {
      const { target, campaign } = await this.recallTarget(tx, token);
      const [type] = await tx.select().from(s.appointmentTypes).where(eq(s.appointmentTypes.id, campaign.appointmentTypeId));
      return { status: target.status, appointmentType: { id: type.id, name: type.name, nameEn: type.nameEn, durationMinutes: type.durationMinutes }, practice: p.name, channel: campaign.channel };
    });
  }

  async recallSlots(slug: string, token: string, from: string, to: string) {
    const p = await this.practice(slug);
    return this.dbs.tenant(p.id, async (tx) => {
      const { campaign } = await this.recallTarget(tx, token);
      return this.scheduling.findSlots(tx, { practiceId: p.id, appointmentTypeId: campaign.appointmentTypeId, from, to, online: false, limit: 400, now: new Date(Date.now() + 3600_000) });
    });
  }

  async bookRecall(slug: string, token: string, dto: d.RescheduleDto) {
    const p = await this.practice(slug);
    const res = await this.dbs.tenant(p.id, async (tx) => {
      const { target, campaign } = await this.recallTarget(tx, token);
      if (target.status !== 'sent') throw unprocessable('recall_closed', 'Über diesen Link wurde bereits gebucht oder Sie haben sich abgemeldet.');
      const a = await this.booking.book(tx, { practiceId: p.id, appointmentTypeId: campaign.appointmentTypeId, practitionerId: dto.practitionerId, start: dto.start, patientId: target.patientId, source: 'recall', status: 'confirmed', online: false, now: new Date(Date.now() + 3600_000) });
      await tx.update(s.recallTargets).set({ status: 'booked', bookedAppointmentId: a.id }).where(eq(s.recallTargets.id, target.id));
      await tx.insert(s.recallEvents).values({ practiceId: p.id, campaignId: campaign.id, targetId: target.id, kind: 'booked' });
      const manageToken = await this.booking.createToken(tx, a, 'manage');
      const msg = await this.notifications.queue(tx, { practiceId: p.id, patientId: target.patientId, appointmentId: a.id, kind: 'booking_confirmation', channel: 'email', link: BookingService.manageLink(slug, manageToken), when: a.startsAt });
      return { a, manageToken, msg };
    });
    await this.notifications.dispatch(p.id, [res.msg?.id]);
    return { startsAt: res.a.startsAt, manageToken: res.manageToken, demoMessage: this.demo(res.msg) };
  }

  async optOutRecall(slug: string, token: string) {
    const p = await this.practice(slug);
    await this.dbs.tenant(p.id, async (tx) => {
      const { target, campaign } = await this.recallTarget(tx, token);
      await setConsent(tx, p.id, target.patientId, 'recall', 'email', false, 'link');
      await setConsent(tx, p.id, target.patientId, 'recall', 'sms', false, 'link');
      if (target.status === 'sent') await tx.update(s.recallTargets).set({ status: 'opted_out' }).where(eq(s.recallTargets.id, target.id));
      await tx.insert(s.recallEvents).values({ practiceId: p.id, campaignId: campaign.id, targetId: target.id, kind: 'consent_withdrawn' });
      await this.audit.log(tx, { practiceId: p.id, action: 'consent.withdrawn', entityType: 'patient', entityId: target.patientId, metadata: { purpose: 'recall', source: 'link' } });
    });
    return { ok: true };
  }

  /** Expired, unconfirmed online reservations are released so the slot becomes bookable again. */
  async expirePending(): Promise<{ released: number }> {
    const cutoff = new Date(Date.now() - 2 * 3600_000);
    const stale = await this.dbs.system((tx) =>
      tx.select().from(s.appointments).where(and(eq(s.appointments.status, 'pending'), sql`${s.appointments.createdAt} < ${cutoff.toISOString()}`)),
    );
    for (const a of stale) {
      await this.dbs.tenant(a.practiceId, (tx) => this.booking.transition(tx, a as Appointment, 'cancelled', null, 'Nicht bestätigt'));
    }
    return { released: stale.length };
  }
}

