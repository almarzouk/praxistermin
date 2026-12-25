import { Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gte, inArray, isNull, ne, sql } from 'drizzle-orm';
import { AuditService } from '../common/audit.service.js';
import type { AuthUser } from '../common/auth/auth.types.js';
import { notFound, unprocessable } from '../common/http/problem.js';
import { offset, Page } from '../common/http/pagination.js';
import { DbService, Tx } from '../database/db.service.js';
import * as s from '../database/schema.js';
import { setConsent } from './consent.helper.js';
import type * as d from './patients.dto.js';

@Injectable()
export class PatientsService {
  constructor(
    private readonly dbs: DbService,
    private readonly audit: AuditService,
  ) {}

  private async upsertContact(tx: Tx, practiceId: string, patientId: string, kind: 'email' | 'mobile', value: string | null | undefined) {
    if (value === undefined) return;
    await tx.delete(s.patientContacts).where(and(eq(s.patientContacts.patientId, patientId), eq(s.patientContacts.kind, kind)));
    if (value) await tx.insert(s.patientContacts).values({ practiceId, patientId, kind, value });
  }

  static async nextPatientNumber(tx: Tx) {
    const [{ n }] = await tx.select({ n: sql<number>`coalesce(max(substring(${s.patients.patientNumber} from 2)::int), 10000) + 1` }).from(s.patients);
    return `P${n}`;
  }

  async list(u: AuthUser, q: d.PatientQuery): Promise<Page<unknown>> {
    return this.dbs.tenant(u.pid, async (tx) => {
      const term = q.q?.trim();
      const where = and(
        isNull(s.patients.mergedIntoId),
        isNull(s.patients.anonymizedAt),
        term
          ? sql`(${s.patients.lastName} ilike ${term + '%'} or ${s.patients.firstName} ilike ${term + '%'} or ${s.patients.patientNumber} ilike ${term + '%'}
              or (${s.patients.lastName} || ' ' || ${s.patients.firstName}) ilike ${'%' + term + '%'}
              or to_char(${s.patients.birthDate}, 'DD.MM.YYYY') = ${term})`
          : undefined,
      );
      const sortCol = q.sort === 'lastVisit' ? s.patients.lastVisitAt : q.sort === 'birthDate' ? s.patients.birthDate : s.patients.lastName;
      const items = await tx
        .select({
          id: s.patients.id, patientNumber: s.patients.patientNumber, firstName: s.patients.firstName, lastName: s.patients.lastName,
          birthDate: s.patients.birthDate, insuranceType: s.patients.insuranceType, lastVisitAt: s.patients.lastVisitAt,
          // Written out as patients.id: in a query on one table Drizzle leaves the table name off, and "id" alone would mean the inner table.
          email: sql<string | null>`(select value from patient_contacts c where c.patient_id = patients.id and c.kind = 'email' limit 1)`,
          mobile: sql<string | null>`(select value from patient_contacts c where c.patient_id = patients.id and c.kind = 'mobile' limit 1)`,
          nextAppointment: sql<string | null>`(select min(starts_at) from appointments a where a.patient_id = patients.id and a.starts_at > now() and a.status in ('pending','confirmed'))`,
        })
        .from(s.patients)
        .where(where)
        .orderBy(q.order === 'desc' ? sql`${sortCol} desc nulls last` : asc(sortCol), asc(s.patients.firstName))
        .limit(q.pageSize)
        .offset(offset(q));
      const [{ total }] = await tx.select({ total: sql<number>`count(*)::int` }).from(s.patients).where(where);
      return { items, total, page: q.page, pageSize: q.pageSize };
    });
  }

  async get(u: AuthUser, id: string) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [p] = await tx.select().from(s.patients).where(eq(s.patients.id, id));
      if (!p) throw notFound('patient');
      const contacts = await tx.select().from(s.patientContacts).where(eq(s.patientContacts.patientId, id));
      const consents = await tx
        .select({ id: s.consents.id, purpose: s.consents.purpose, channel: s.consents.channel, grantedAt: s.consents.grantedAt, withdrawnAt: s.consents.withdrawnAt, source: s.consents.source, version: s.consentTexts.version })
        .from(s.consents)
        .innerJoin(s.consentTexts, eq(s.consentTexts.id, s.consents.consentTextId))
        .where(eq(s.consents.patientId, id))
        .orderBy(desc(s.consents.grantedAt));
      const notes = await tx
        .select({ id: s.patientNotes.id, body: s.patientNotes.body, createdAt: s.patientNotes.createdAt, author: sql<string>`(select first_name || ' ' || last_name from users where users.id = ${s.patientNotes.authorUserId})` })
        .from(s.patientNotes)
        .where(eq(s.patientNotes.patientId, id))
        .orderBy(desc(s.patientNotes.createdAt));
      const appointments = await tx
        .select({ id: s.appointments.id, startsAt: s.appointments.startsAt, status: s.appointments.status, source: s.appointments.source, typeName: s.appointmentTypes.name, practitionerId: s.appointments.practitionerId })
        .from(s.appointments)
        .innerJoin(s.appointmentTypes, eq(s.appointmentTypes.id, s.appointments.appointmentTypeId))
        .where(eq(s.appointments.patientId, id))
        .orderBy(desc(s.appointments.startsAt))
        .limit(100);
      const waitlist = await tx.select().from(s.waitlistEntries).where(eq(s.waitlistEntries.patientId, id));
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'patient.viewed', entityType: 'patient', entityId: id });
      return { ...p, contacts, consents, notes, appointments, waitlist };
    });
  }

  async create(u: AuthUser, dto: d.PatientDto) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [p] = await tx
        .insert(s.patients)
        .values({ practiceId: u.pid, patientNumber: await PatientsService.nextPatientNumber(tx), firstName: dto.firstName, lastName: dto.lastName, birthDate: dto.birthDate, insuranceType: dto.insuranceType })
        .returning();
      await this.upsertContact(tx, u.pid, p.id, 'email', dto.email);
      await this.upsertContact(tx, u.pid, p.id, 'mobile', dto.mobile);
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'patient.created', entityType: 'patient', entityId: p.id });
      return p;
    });
  }

  async update(u: AuthUser, id: string, dto: d.UpdatePatientDto) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const { email, mobile, ...rest } = dto;
      const [p] = Object.keys(rest).length
        ? await tx.update(s.patients).set(rest).where(and(eq(s.patients.id, id), isNull(s.patients.anonymizedAt))).returning()
        : await tx.select().from(s.patients).where(and(eq(s.patients.id, id), isNull(s.patients.anonymizedAt)));
      if (!p) throw notFound('patient');
      await this.upsertContact(tx, u.pid, id, 'email', email);
      await this.upsertContact(tx, u.pid, id, 'mobile', mobile);
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'patient.updated', entityType: 'patient', entityId: id, metadata: { fields: Object.keys(dto) } });
      return p;
    });
  }

  async changeConsent(u: AuthUser, id: string, dto: d.ConsentChangeDto) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [p] = await tx.select({ id: s.patients.id }).from(s.patients).where(eq(s.patients.id, id));
      if (!p) throw notFound('patient');
      await setConsent(tx, u.pid, id, dto.purpose, dto.channel, dto.granted, 'reception');
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: dto.granted ? 'consent.granted' : 'consent.withdrawn', entityType: 'patient', entityId: id, metadata: { ...dto } });
      return { ok: true };
    });
  }

  async addNote(u: AuthUser, id: string, dto: d.NoteDto) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [p] = await tx.select({ id: s.patients.id }).from(s.patients).where(eq(s.patients.id, id));
      if (!p) throw notFound('patient');
      const [n] = await tx.insert(s.patientNotes).values({ practiceId: u.pid, patientId: id, authorUserId: u.sub, body: dto.body }).returning();
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'patient.note_added', entityType: 'patient', entityId: id });
      return n;
    });
  }

  /** Same name and birth date, not yet merged: probable duplicates for reception to review. */
  duplicates(u: AuthUser) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const rows = await tx.execute(sql`
        select lower(last_name) as last_name, lower(first_name) as first_name, birth_date,
               json_agg(json_build_object('id', id, 'patientNumber', patient_number, 'firstName', first_name, 'lastName', last_name, 'createdAt', created_at) order by created_at) as patients
        from patients
        where merged_into_id is null and anonymized_at is null
        group by 1, 2, 3 having count(*) > 1
        order by 1 limit 100`);
      return rows.rows;
    });
  }

  /** Moves everything from the duplicate onto the kept record, then anonymises the duplicate. */
  async merge(u: AuthUser, keepId: string, dto: d.MergeDto) {
    if (keepId === dto.duplicateId) throw unprocessable('same_patient', 'Bitte zwei verschiedene Datensätze wählen.');
    return this.dbs.tenant(u.pid, async (tx) => {
      const found = await tx.select().from(s.patients).where(and(inArray(s.patients.id, [keepId, dto.duplicateId]), isNull(s.patients.mergedIntoId)));
      if (found.length !== 2) throw notFound('patient');
      for (const t of [s.appointments, s.consents, s.patientNotes, s.waitlistEntries, s.notifications, s.recallTargets] as const) {
        await tx.update(t).set({ patientId: keepId } as never).where(eq(t.patientId, dto.duplicateId));
      }
      const keepContacts = await tx.select().from(s.patientContacts).where(eq(s.patientContacts.patientId, keepId));
      const dupContacts = await tx.select().from(s.patientContacts).where(eq(s.patientContacts.patientId, dto.duplicateId));
      for (const c of dupContacts) {
        if (!keepContacts.some((k) => k.kind === c.kind && k.value.toLowerCase() === c.value.toLowerCase())) {
          await tx.update(s.patientContacts).set({ patientId: keepId, isPrimary: !keepContacts.some((k) => k.kind === c.kind) }).where(eq(s.patientContacts.id, c.id));
        }
      }
      await tx.delete(s.patientContacts).where(eq(s.patientContacts.patientId, dto.duplicateId));
      await tx.update(s.patients).set({ mergedIntoId: keepId, firstName: '—', lastName: 'Zusammengeführt', anonymizedAt: new Date() }).where(eq(s.patients.id, dto.duplicateId));
      const [{ last }] = await tx.select({ last: sql<string | null>`max(starts_at)` }).from(s.appointments).where(and(eq(s.appointments.patientId, keepId), eq(s.appointments.status, 'done')));
      await tx.update(s.patients).set({ lastVisitAt: last ? new Date(last) : null }).where(eq(s.patients.id, keepId));
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'patient.merged', entityType: 'patient', entityId: keepId, metadata: { duplicateId: dto.duplicateId } });
      return { keptId: keepId };
    });
  }

  /** Art. 15 DSGVO: everything the system holds about one patient, as JSON. */
  async export(u: AuthUser, id: string) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [p] = await tx.select().from(s.patients).where(eq(s.patients.id, id));
      if (!p) throw notFound('patient');
      const data = {
        exportedAt: new Date().toISOString(),
        patient: p,
        contacts: await tx.select().from(s.patientContacts).where(eq(s.patientContacts.patientId, id)),
        consents: await tx.select().from(s.consents).where(eq(s.consents.patientId, id)),
        appointments: await tx.select().from(s.appointments).where(eq(s.appointments.patientId, id)),
        notes: await tx.select().from(s.patientNotes).where(eq(s.patientNotes.patientId, id)),
        notifications: await tx.select({ kind: s.notifications.kind, channel: s.notifications.channel, status: s.notifications.status, createdAt: s.notifications.createdAt }).from(s.notifications).where(eq(s.notifications.patientId, id)),
        waitlist: await tx.select().from(s.waitlistEntries).where(eq(s.waitlistEntries.patientId, id)),
      };
      await tx.insert(s.dataRequests).values({ practiceId: u.pid, patientId: id, kind: 'export', status: 'done', handledBy: u.sub, completedAt: new Date(), result: { records: Object.values(data).flat().length } });
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'patient.exported', entityType: 'patient', entityId: id });
      return data;
    });
  }

  /**
   * Art. 17 DSGVO: removes identifying data. Future appointments are cancelled; past appointment
   * rows stay anonymised so statistics remain correct.
   */
  async erase(u: AuthUser, id: string) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [p] = await tx.select().from(s.patients).where(and(eq(s.patients.id, id), isNull(s.patients.anonymizedAt)));
      if (!p) throw notFound('patient');
      const future = await tx.select({ id: s.appointments.id }).from(s.appointments).where(and(eq(s.appointments.patientId, id), gte(s.appointments.startsAt, new Date()), ne(s.appointments.status, 'cancelled')));
      if (future.length) {
        await tx.update(s.appointmentResources).set({ active: false }).where(inArray(s.appointmentResources.appointmentId, future.map((f) => f.id)));
        await tx.update(s.appointments).set({ status: 'cancelled', cancelledAt: new Date(), cancelReason: 'Löschung (Art. 17 DSGVO)' }).where(inArray(s.appointments.id, future.map((f) => f.id)));
      }
      await anonymizePatient(tx, id);
      await tx.insert(s.dataRequests).values({ practiceId: u.pid, patientId: id, kind: 'erasure', status: 'done', handledBy: u.sub, completedAt: new Date(), result: { cancelledAppointments: future.length } });
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'patient.erased', entityType: 'patient', entityId: id });
      return { cancelledAppointments: future.length };
    });
  }
}

export async function anonymizePatient(tx: Tx, id: string) {
  await tx.delete(s.patientContacts).where(eq(s.patientContacts.patientId, id));
  await tx.delete(s.patientNotes).where(eq(s.patientNotes.patientId, id));
  await tx.delete(s.waitlistEntries).where(eq(s.waitlistEntries.patientId, id));
  await tx.update(s.consents).set({ withdrawnAt: new Date() }).where(and(eq(s.consents.patientId, id), isNull(s.consents.withdrawnAt)));
  await tx.update(s.notifications).set({ recipient: '—', subject: '—', body: '—' }).where(eq(s.notifications.patientId, id));
  await tx.update(s.appointments).set({ orgNote: null, anonymizedAt: new Date() }).where(eq(s.appointments.patientId, id));
  await tx.update(s.patients).set({ firstName: '—', lastName: 'Gelöscht', birthDate: '1900-01-01', anonymizedAt: new Date() }).where(eq(s.patients.id, id));
}
