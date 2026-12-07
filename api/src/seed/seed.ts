import { de, Faker } from '@faker-js/faker';
import { sql } from 'drizzle-orm';
import { DateTime } from 'luxon';
import { createHash } from 'node:crypto';
import { hashPassword } from '../auth/password.js';
import { DbService, Tx } from '../database/db.service.js';
import * as s from '../database/schema.js';
import { DEFAULT_TEMPLATES } from '../notifications/templates.js';
import { ReportsService } from '../reports/reports.service.js';
import { localDateTime, PRACTICE_TZ, toRange } from '../scheduling/slot-engine.js';
import { CONSENT_TEXTS, PRACTICES, PracticeSpec } from './demo-data.js';
import { holidaysFor, STATE_NAMES, STATES } from './holidays.js';

export interface SeedOptions {
  staffPassword: string; // private, writable staff accounts
  ownerPassword: string; // the owner account (admin of both practices)
  demoPassword: string; // public, read-only demo accounts
  now?: Date;
  /** Smaller data set for tests. */
  small?: boolean;
}

type Interval = [number, number];
const free = (busy: Interval[] | undefined, a: number, b: number) => !busy || !busy.some(([x, y]) => a < y && x < b);

/**
 * Builds the whole demo world: two practices, staff, demo and private accounts, 600 synthetic
 * patients, three months of history, a busy waiting room today and four weeks of bookings ahead.
 * Deterministic (fixed faker seed), dates relative to "now" so the demo always looks current.
 */
export async function seedDemo(dbs: DbService, opts: SeedOptions) {
  const now = opts.now ?? new Date();
  const faker = new Faker({ locale: [de] });
  faker.seed(20261207);
  const rnd = () => faker.number.float({ min: 0, max: 1 });
  const pick = <T>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
  const today = DateTime.fromJSDate(now, { zone: PRACTICE_TZ }).startOf('day');
  const historyDays = opts.small ? 10 : 90;
  const futureDays = opts.small ? 10 : 30;

  const [staffHash, ownerHash, demoHash] = await Promise.all([hashPassword(opts.staffPassword), hashPassword(opts.ownerPassword), hashPassword(opts.demoPassword)]);

  await dbs.system(async (tx) => {
    await tx.execute(sql`truncate practices, users, holiday_calendars restart identity cascade`);

    // ---- holidays for all 16 states, last year to next year ----
    for (const st of STATES) {
      const [cal] = await tx.insert(s.holidayCalendars).values({ state: st, name: STATE_NAMES[st] }).returning();
      const rows = [today.year - 1, today.year, today.year + 1].flatMap((y) => holidaysFor(st, y).map((h) => ({ calendarId: cal.id, ...h })));
      await tx.insert(s.publicHolidays).values(rows);
    }
    const holidayNI = new Set([today.year - 1, today.year, today.year + 1].flatMap((y) => holidaysFor('NI', y).map((h) => h.date)));

    const [owner] = await tx.insert(s.users).values({ email: 'inhaber@praxistermin.example', passwordHash: ownerHash, firstName: 'Praxis', lastName: 'Inhaber' }).returning();

    for (const spec of PRACTICES) {
      await seedPractice(tx, spec, { faker, rnd, pick, now, today, historyDays, futureDays, staffHash, demoHash, ownerId: owner.id, holidays: holidayNI, small: !!opts.small });
    }
  });

  // daily statistics for the whole period
  const practices = await dbs.db.select().from(s.practices);
  for (const p of practices) {
    await dbs.tenant(p.id, (tx) =>
      new ReportsService(dbs, { register: () => undefined } as never).refresh(tx, p.id, { from: today.minus({ days: historyDays }).toISODate()!, to: today.plus({ days: futureDays }).toISODate()! }),
    );
  }
}

interface Ctx {
  faker: Faker;
  rnd: () => number;
  pick: <T>(xs: T[]) => T;
  now: Date;
  today: DateTime;
  historyDays: number;
  futureDays: number;
  staffHash: string;
  demoHash: string;
  ownerId: string;
  holidays: Set<string>;
  small: boolean;
}

async function insertMany<T extends Record<string, unknown>>(tx: Tx, table: Parameters<Tx['insert']>[0], rows: T[]) {
  for (let i = 0; i < rows.length; i += 1000) if (rows.slice(i, i + 1000).length) await tx.insert(table).values(rows.slice(i, i + 1000) as never);
}

async function seedPractice(tx: Tx, spec: PracticeSpec, c: Ctx) {
  const { faker, rnd, pick } = c;
  const [p] = await tx.insert(s.practices).values({
    slug: spec.slug, name: spec.name, specialty: spec.specialty, state: spec.state, street: spec.street, zip: spec.zip, city: spec.city,
    phone: spec.phone, email: spec.email, website: `https://www.${spec.domain}`, slotStepMinutes: 10,
  }).returning();
  const pid = p.id;

  const loc: Record<string, string> = {};
  for (const l of spec.locations) {
    const [row] = await tx.insert(s.locations).values({ practiceId: pid, name: l.name, street: l.street, zip: l.zip, city: l.city, phone: l.phone, isMain: !!l.main }).returning();
    loc[l.key] = row.id;
  }
  const rooms = await tx.insert(s.rooms).values(spec.rooms.map((r) => ({ practiceId: pid, name: r.name, kind: r.kind, locationId: loc[r.loc] }))).returning();
  const devices = await tx.insert(s.devices).values(spec.devices.map((d) => ({ practiceId: pid, name: d.name, kind: d.kind, locationId: loc[d.loc] }))).returning();

  const doc: Record<string, typeof s.practitioners.$inferSelect> = {};
  for (const d of spec.practitioners) {
    const [row] = await tx.insert(s.practitioners).values({ practiceId: pid, locationId: loc[d.loc], title: d.title, firstName: d.firstName, lastName: d.lastName, specialty: d.specialty, color: d.color }).returning();
    doc[d.key] = row;
    await tx.insert(s.workingHours).values(d.hours.map(([weekday, startTime, endTime]) => ({ practiceId: pid, practitionerId: row.id, locationId: loc[d.loc], weekday, startTime, endTime })));
  }

  const types: (typeof s.appointmentTypes.$inferSelect & { spec: PracticeSpec['types'][number] })[] = [];
  for (const t of spec.types) {
    const [row] = await tx.insert(s.appointmentTypes).values({
      practiceId: pid, code: t.code, name: t.name, nameEn: t.nameEn, description: t.description, category: t.category, durationMinutes: t.duration,
      color: t.color, roomKind: t.roomKind ?? null, deviceKind: t.deviceKind ?? null, insuranceTypes: t.insurance ?? ['gkv', 'pkv', 'selbst'], recallMonths: t.recallMonths ?? null,
    }).returning();
    types.push({ ...row, spec: t });
    await tx.insert(s.bookingRules).values({
      practiceId: pid, appointmentTypeId: row.id, onlineBookable: t.rule.online, allowNewPatients: t.rule.newP, allowExistingPatients: t.rule.existingP,
      minLeadMinutes: t.rule.lead, maxDaysAhead: t.rule.maxDays, cancelDeadlineHours: t.rule.cancel, bufferMinutes: t.rule.buffer ?? 0,
    });
    if (t.quota) await tx.insert(s.dailyQuotas).values({ practiceId: pid, appointmentTypeId: row.id, weekday: null, maxPerDay: t.quota });
    await tx.insert(s.appointmentTypePractitioners).values(t.doctors.map((k) => ({ practiceId: pid, appointmentTypeId: row.id, practitionerId: doc[k].id })));
  }

  // ---- users ----
  const memberships: (typeof s.memberships.$inferInsert)[] = [{ userId: c.ownerId, practiceId: pid, role: 'admin' }];
  const staffIds: string[] = [];
  for (const u of spec.staff) {
    const [row] = await tx.insert(s.users).values({ email: u.email, passwordHash: c.staffHash, firstName: u.firstName, lastName: u.lastName }).returning();
    memberships.push({ userId: row.id, practiceId: pid, role: u.role, practitionerId: u.doctor ? doc[u.doctor].id : null });
    staffIds.push(row.id);
  }
  for (const u of spec.demo) {
    const [row] = await tx.insert(s.users).values({ email: u.email, passwordHash: c.demoHash, firstName: u.firstName, lastName: u.lastName, isDemo: true }).returning();
    memberships.push({ userId: row.id, practiceId: pid, role: u.role, practitionerId: u.doctor ? doc[u.doctor].id : null });
  }
  await tx.insert(s.memberships).values(memberships);

  // ---- settings: consent texts, templates, reminder and retention rules, screens ----
  const texts = await tx.insert(s.consentTexts).values(CONSENT_TEXTS.map((t) => ({ practiceId: pid, purpose: t.purpose, channel: t.channel, version: 1, body: t.body, bodyEn: t.bodyEn }))).returning();
  const textId = (purpose: string, channel: string | null) => texts.find((t) => t.purpose === purpose && t.channel === channel)!.id;
  await tx.insert(s.notificationTemplates).values(
    Object.entries(DEFAULT_TEMPLATES).flatMap(([kind, t]) => [
      { practiceId: pid, kind, channel: 'email' as const, subject: t.subject, body: t.body },
      { practiceId: pid, kind, channel: 'sms' as const, subject: t.subject, body: t.sms },
    ]),
  );
  await tx.insert(s.reminderRules).values([
    { practiceId: pid, channel: 'email', hoursBefore: 24 },
    { practiceId: pid, channel: 'sms', hoursBefore: 3 },
  ]);
  await tx.insert(s.retentionRules).values([
    { practiceId: pid, entity: 'appointments', keepDays: 180, action: 'anonymize' },
    { practiceId: pid, entity: 'notifications', keepDays: 120, action: 'delete' },
    { practiceId: pid, entity: 'waitlist', keepDays: 60, action: 'delete' },
    { practiceId: pid, entity: 'audit_events', keepDays: 730, action: 'delete' },
  ]);
  for (const l of spec.locations) {
    await tx.insert(s.displayScreens).values({ practiceId: pid, locationId: loc[l.key], name: `Wartezimmer ${l.name}`, publicKey: `demo-${spec.slug}-${l.key}` });
  }

  // ---- patients ----
  const nPatients = c.small ? 40 : spec.patients;
  const patients: (typeof s.patients.$inferSelect & { reminderEmail: boolean; reminderSms: boolean; hasEmail: boolean; hasMobile: boolean })[] = [];
  const pRows: (typeof s.patients.$inferInsert)[] = [];
  for (let i = 0; i < nPatients; i++) {
    const sex = rnd() < 0.52 ? 'female' : 'male';
    const birth = faker.date.birthdate({ min: 2, max: 92, mode: 'age', refDate: c.now });
    const ins = rnd() < 0.86 ? 'gkv' : rnd() < 0.85 ? 'pkv' : 'selbst';
    pRows.push({ practiceId: pid, patientNumber: `P${10001 + i}`, firstName: faker.person.firstName(sex), lastName: faker.person.lastName(), birthDate: birth.toISOString().slice(0, 10), insuranceType: ins as 'gkv', createdAt: faker.date.past({ years: 6, refDate: c.now }) });
  }
  // a few deliberate duplicates so "merge duplicates" has something to show
  for (let i = 0; i < 3; i++) pRows.push({ ...pRows[i * 7], patientNumber: `P${10001 + nPatients + i}`, createdAt: new Date(c.now.getTime() - 86_400_000 * (i + 2)) });
  const inserted = await tx.insert(s.patients).values(pRows).returning();
  const contacts: (typeof s.patientContacts.$inferInsert)[] = [];
  const consents: (typeof s.consents.$inferInsert)[] = [];
  for (const pt of inserted) {
    const hasEmail = rnd() < 0.86;
    const hasMobile = rnd() < 0.72;
    const domain = pick(['mail.example', 'post.example', 'web.example', 'online.example']);
    if (hasEmail) contacts.push({ practiceId: pid, patientId: pt.id, kind: 'email', value: `${faker.helpers.slugify(pt.firstName).toLowerCase()}.${faker.helpers.slugify(pt.lastName).toLowerCase()}${Math.floor(rnd() * 90 + 10)}@${domain}` });
    if (hasMobile) contacts.push({ practiceId: pid, patientId: pt.id, kind: 'mobile', value: `+49 15${Math.floor(rnd() * 9)} ${Math.floor(1000000 + rnd() * 8999999)}` });
    const reminderEmail = hasEmail && rnd() < 0.72;
    const reminderSms = hasMobile && rnd() < 0.35;
    const granted = faker.date.between({ from: pt.createdAt, to: c.now });
    if (reminderEmail) consents.push({ practiceId: pid, patientId: pt.id, consentTextId: textId('reminder', 'email'), purpose: 'reminder', channel: 'email', grantedAt: granted, source: pick(['online', 'reception']) });
    if (reminderSms) consents.push({ practiceId: pid, patientId: pt.id, consentTextId: textId('reminder', 'sms'), purpose: 'reminder', channel: 'sms', grantedAt: granted, source: 'reception' });
    if (hasEmail && rnd() < 0.45) {
      const withdrawn = rnd() < 0.08 ? faker.date.between({ from: granted, to: c.now }) : null;
      consents.push({ practiceId: pid, patientId: pt.id, consentTextId: textId('recall', 'email'), purpose: 'recall', channel: 'email', grantedAt: granted, withdrawnAt: withdrawn, source: pick(['online', 'reception']) });
    }
    patients.push({ ...pt, reminderEmail, reminderSms, hasEmail, hasMobile });
  }
  await insertMany(tx, s.patientContacts, contacts);
  await insertMany(tx, s.consents, consents);
  const active = patients.slice(0, nPatients);
  // Some patients come often, most rarely: a skewed pick.
  const pickPatient = () => active[Math.floor(Math.pow(rnd(), 1.6) * active.length)];

  // ---- appointments ----
  const busy = new Map<string, Interval[]>();
  const occupy = (id: string, a: number, b: number) => (busy.get(id) ?? busy.set(id, []).get(id)!).push([a, b]);
  const appts: (typeof s.appointments.$inferInsert)[] = [];
  const resources: (typeof s.appointmentResources.$inferInsert)[] = [];
  const queues: (typeof s.queueEntries.$inferInsert)[] = [];
  const checkIns: (typeof s.checkIns.$inferInsert)[] = [];
  const events: (typeof s.appointmentStatusEvents.$inferInsert)[] = [];
  const counters = new Map<string, number>();
  const nowMs = c.now.getTime();
  const todayIso = c.today.toISODate()!;

  // absences: one doctor on holiday next week, one ill day in the past
  const docs = Object.values(doc);
  const vacStart = c.today.plus({ days: 7 }).set({ weekday: 1 }).startOf('day');
  await tx.insert(s.absences).values([
    { practiceId: pid, practitionerId: docs[1].id, startsAt: vacStart.toJSDate(), endsAt: vacStart.plus({ days: 5 }).toJSDate(), reason: 'urlaub', note: 'Sommerurlaub' },
    { practiceId: pid, practitionerId: docs[2].id, startsAt: c.today.minus({ days: 20 }).toJSDate(), endsAt: c.today.minus({ days: 19 }).toJSDate(), reason: 'krank' },
    { practiceId: pid, practitionerId: docs[0].id, startsAt: c.today.plus({ days: 18 }).set({ hour: 13 }).toJSDate(), endsAt: c.today.plus({ days: 18 }).set({ hour: 18 }).toJSDate(), reason: 'fortbildung', note: 'Qualitätszirkel' },
  ]);
  const absences = await tx.select().from(s.absences);

  for (let offset = -c.historyDays; offset <= c.futureDays; offset++) {
    const day = c.today.plus({ days: offset });
    const date = day.toISODate()!;
    if (c.holidays.has(date)) continue;
    // Weekly team meeting on Wednesdays 12:30–13:00 is blocked in each doctor's calendar.
    for (const d of spec.practitioners) {
      const prac = doc[d.key];
      const myTypes = types.filter((t) => t.spec.doctors.includes(d.key));
      const weights = myTypes.map((t) => t.spec.weight);
      const totalW = weights.reduce((a, b) => a + b, 0);
      for (const [weekday, from, to] of d.hours) {
        if (weekday !== day.weekday) continue;
        let t = localDateTime(date, from).toMillis();
        const end = localDateTime(date, to).toMillis();
        const fill = offset < 0 ? 0.8 : offset === 0 ? 0.88 : Math.max(0.12, 0.75 - offset * 0.022);
        while (t < end) {
          if (absences.some((a) => a.practitionerId === prac.id && t < a.endsAt.getTime() && a.startsAt.getTime() < t + 600_000)) { t += 600_000; continue; }
          if (rnd() > fill) { t += 600_000; continue; }
          let r = rnd() * totalW;
          const type = myTypes.find((_, i) => (r -= weights[i]) < 0) ?? myTypes[0];
          const e = t + type.durationMinutes * 60_000;
          if (e > end) { t += 600_000; continue; }
          const room = type.roomKind ? rooms.find((x) => x.kind === type.roomKind && x.locationId === prac.locationId && free(busy.get(x.id), t, e)) : null;
          const device = type.deviceKind ? devices.find((x) => x.kind === type.deviceKind && x.locationId === prac.locationId && free(busy.get(x.id), t, e)) : null;
          if ((type.roomKind && !room) || (type.deviceKind && !device)) { t += 600_000; continue; }
          let patient = pickPatient();
          for (let k = 0; k < 5 && !type.insuranceTypes.includes(patient.insuranceType); k++) patient = pickPatient();
          if (!type.insuranceTypes.includes(patient.insuranceType)) { t += 600_000; continue; }

          const id = faker.string.uuid();
          const source = type.spec.rule.online ? (rnd() < 0.42 ? 'online' : rnd() < 0.85 ? 'phone' : 'walk_in') : 'phone';
          const reminded = (patient.reminderEmail || patient.reminderSms) && t - nowMs < 24 * 3600_000;
          let status: (typeof s.appointmentStatusEnum.enumValues)[number] = 'confirmed';
          const qStart = { arrived: 0, called: 0, started: 0, finished: 0 };
          if (rnd() < 0.055) status = 'cancelled';
          else if (e < nowMs - 15 * 60_000) status = rnd() < (reminded ? 0.035 : 0.085) ? 'no_show' : 'done';
          else if (t < nowMs + 20 * 60_000 && date === todayIso) status = t < nowMs - 5 * 60_000 ? 'in_room' : 'arrived';
          else if (offset > 0 && source === 'online' && rnd() < 0.02) status = 'pending';

          appts.push({
            id, practiceId: pid, locationId: prac.locationId, appointmentTypeId: type.id, practitionerId: prac.id, roomId: room?.id ?? null, deviceId: device?.id ?? null,
            patientId: patient.id, startsAt: new Date(t), endsAt: new Date(e), status, source: source as 'online', insuranceType: patient.insuranceType,
            reminderSentAt: reminded && status !== 'cancelled' ? new Date(t - 24 * 3600_000) : null,
            cancelledAt: status === 'cancelled' ? new Date(t - 2 * 86_400_000) : null, cancelReason: status === 'cancelled' ? pick(['Patient (online)', 'Patient (telefonisch)', 'Praxis']) : null,
            createdAt: new Date(Math.min(nowMs, t) - Math.floor(rnd() * 20 + 1) * 86_400_000), updatedAt: new Date(Math.min(nowMs, t)),
          });
          const period = toRange(new Date(t), new Date(e));
          const isActive = status !== 'cancelled';
          resources.push({ practiceId: pid, appointmentId: id, resourceKind: 'practitioner', resourceId: prac.id, period, active: isActive });
          if (room) resources.push({ practiceId: pid, appointmentId: id, resourceKind: 'room', resourceId: room.id, period, active: isActive });
          if (device) resources.push({ practiceId: pid, appointmentId: id, resourceKind: 'device', resourceId: device.id, period, active: isActive });
          if (isActive) {
            if (room) occupy(room.id, t, e);
            if (device) occupy(device.id, t, e);
          }
          events.push({ practiceId: pid, appointmentId: id, toStatus: status === 'pending' ? 'pending' : 'confirmed', note: `source:${source}`, createdAt: new Date(Math.min(nowMs, t) - 86_400_000) });
          if (status !== 'confirmed' && status !== 'pending') events.push({ practiceId: pid, appointmentId: id, fromStatus: 'confirmed', toStatus: status, createdAt: new Date(Math.min(nowMs, e)) });

          if (['done', 'in_room', 'arrived'].includes(status)) {
            const key = `${prac.locationId}:${date}`;
            const n = (counters.get(key) ?? 0) + 1;
            counters.set(key, n);
            qStart.arrived = t - Math.floor(rnd() * 12 + 1) * 60_000;
            qStart.called = t + Math.floor(rnd() * 22 - 3) * 60_000;
            qStart.started = qStart.called + 60_000;
            qStart.finished = e + Math.floor(rnd() * 6) * 60_000;
            const qStatus = status === 'done' ? 'done' : status === 'in_room' ? 'in_room' : qStart.called < nowMs && rnd() < 0.3 ? 'called' : 'waiting';
            queues.push({
              practiceId: pid, locationId: prac.locationId, appointmentId: id, serviceDate: date, callNumber: n, status: qStatus as 'done', roomId: room?.id ?? null,
              arrivedAt: new Date(Math.min(qStart.arrived, nowMs - 60_000)),
              calledAt: qStatus === 'waiting' ? null : new Date(Math.min(qStart.called, nowMs)),
              startedAt: qStatus === 'done' || qStatus === 'in_room' ? new Date(Math.min(qStart.started, nowMs)) : null,
              finishedAt: qStatus === 'done' ? new Date(qStart.finished) : null,
            });
            checkIns.push({ practiceId: pid, appointmentId: id, method: rnd() < 0.25 ? 'qr' : 'reception', checkedInAt: new Date(Math.min(qStart.arrived, nowMs - 60_000)) });
          }
          t = e + (type.spec.rule.buffer ?? 0) * 60_000;
        }
      }
    }
  }
  await insertMany(tx, s.appointments, appts);
  await insertMany(tx, s.appointmentResources, resources);
  await insertMany(tx, s.appointmentStatusEvents, events);
  await insertMany(tx, s.queueEntries, queues);
  await insertMany(tx, s.checkIns, checkIns);
  for (const [key, n] of counters) {
    const [locationId, serviceDate] = key.split(':');
    await tx.insert(s.callNumbers).values({ practiceId: pid, locationId, serviceDate, lastNumber: n });
  }
  await tx.execute(sql`update patients p set last_visit_at = x.last from (select patient_id, max(starts_at) as last from appointments where status = 'done' group by 1) x where x.patient_id = p.id`);
  // Older visits before the generated window, so recall campaigns have patients who are due.
  await tx.execute(sql`update patients set last_visit_at = now() - (interval '1 day' * (200 + (abs(hashtext(id::text)) % 700))) where last_visit_at is null and anonymized_at is null`);

  // ---- weekly team meeting blocks (future, Wednesdays) ----
  for (let w = 0; w < 4; w++) {
    const wed = c.today.plus({ weeks: w }).set({ weekday: 3 });
    if (wed < c.today) continue;
    const sMs = localDateTime(wed.toISODate()!, '12:30').toJSDate();
    const eMs = localDateTime(wed.toISODate()!, '13:00').toJSDate();
    for (const d of docs) {
      if ((busy.get(d.id) ?? []).length) continue;
      const overlap = appts.some((a) => a.practitionerId === d.id && a.status !== 'cancelled' && (a.startsAt as Date) < eMs && sMs < (a.endsAt as Date));
      if (overlap) continue;
      const [b] = await tx.insert(s.blocks).values({ practiceId: pid, practitionerId: d.id, startsAt: sMs, endsAt: eMs, reason: 'Teambesprechung' }).returning();
      await tx.insert(s.appointmentResources).values({ practiceId: pid, blockId: b.id, resourceKind: 'practitioner', resourceId: d.id, period: toRange(sMs, eMs) });
    }
  }

  // ---- notifications (history of the last 14 days and reminders for tomorrow) ----
  const notes: (typeof s.notifications.$inferInsert)[] = [];
  const byId = new Map(patients.map((x) => [x.id, x]));
  for (const a of appts) {
    const start = a.startsAt as Date;
    if (start.getTime() < nowMs - 14 * 86_400_000 || start.getTime() > nowMs + 2 * 86_400_000) continue;
    const pt = byId.get(a.patientId!)!;
    const dt = DateTime.fromJSDate(start, { zone: PRACTICE_TZ }).setLocale('de');
    const who = `${pt.firstName} ${pt.lastName}`;
    const email = pt.hasEmail ? `${faker.helpers.slugify(pt.firstName).toLowerCase()}@…` : null;
    if (a.reminderSentAt && email) {
      notes.push({
        practiceId: pid, patientId: pt.id, appointmentId: a.id as string, kind: 'reminder', channel: 'email', recipient: email,
        subject: `Erinnerung an Ihren Termin bei ${spec.name}`,
        body: `Guten Tag ${who},\n\nwir erinnern Sie an Ihren Termin am ${dt.toFormat('cccc, d. LLLL yyyy')} um ${dt.toFormat('HH:mm')} Uhr.\n\nIhr Team von ${spec.name}`,
        status: pt.reminderEmail ? 'sent' : 'skipped', skipReason: pt.reminderEmail ? 'simulated' : 'no_consent', sentAt: a.reminderSentAt as Date, createdAt: a.reminderSentAt as Date,
      });
    }
    if (a.source === 'online' && email) {
      notes.push({
        practiceId: pid, patientId: pt.id, appointmentId: a.id as string, kind: 'booking_confirmation', channel: 'email', recipient: email,
        subject: `Ihr Termin bei ${spec.name} ist bestätigt`, body: `Guten Tag ${who},\n\nIhr Termin am ${dt.toFormat('cccc, d. LLLL yyyy')} um ${dt.toFormat('HH:mm')} Uhr ist bestätigt.\n\nIhr Team von ${spec.name}`,
        status: 'sent', skipReason: 'simulated', sentAt: a.createdAt as Date, createdAt: a.createdAt as Date,
      });
    }
  }
  await insertMany(tx, s.notifications, notes);

  // ---- waitlist ----
  const onlineTypes = types.filter((t) => t.spec.rule.online);
  const wl: (typeof s.waitlistEntries.$inferInsert)[] = [];
  for (let i = 0; i < (c.small ? 3 : 14); i++) {
    const startD = c.today.plus({ days: Math.floor(rnd() * 5) });
    wl.push({ practiceId: pid, patientId: pickPatient().id, appointmentTypeId: pick(onlineTypes).id, practitionerId: rnd() < 0.4 ? pick(docs).id : null, earliestDate: startD.toISODate()!, latestDate: startD.plus({ days: 7 + Math.floor(rnd() * 14) }).toISODate()!, status: i < 2 ? 'booked' : 'waiting', createdAt: new Date(nowMs - (14 - i) * 86_400_000) });
  }
  await tx.insert(s.waitlistEntries).values(wl);

  // ---- recall: one sent campaign with results, one draft ----
  const recallType = types.find((t) => t.category === 'vorsorge' || t.category === 'kontrolle')!;
  const [sent] = await tx.insert(s.recallCampaigns).values({ practiceId: pid, name: `${recallType.name} – Erinnerung Herbst`, category: recallType.category === 'vorsorge' ? 'vorsorge' : 'kontrolle', appointmentTypeId: recallType.id, monthsSinceLastVisit: 12, channel: 'email', status: 'sent', createdBy: staffIds[0], sentAt: new Date(nowMs - 21 * 86_400_000), createdAt: new Date(nowMs - 22 * 86_400_000) }).returning();
  const recallPatients = active.filter((x) => consents.some((k) => k.patientId === x.id && k.purpose === 'recall' && !k.withdrawnAt)).slice(0, c.small ? 4 : 40);
  if (recallPatients.length) {
    const targets = await tx.insert(s.recallTargets).values(recallPatients.map((x, i) => ({ practiceId: pid, campaignId: sent.id, patientId: x.id, status: i % 5 === 0 ? 'booked' : i % 11 === 0 ? 'opted_out' : 'sent', sentAt: sent.sentAt, tokenHash: createHash('sha256').update(`${x.id}recall`).digest('hex') }))).returning();
    await tx.insert(s.recallEvents).values(targets.map((t) => ({ practiceId: pid, campaignId: sent.id, targetId: t.id, kind: t.status === 'booked' ? 'booked' : t.status === 'opted_out' ? 'consent_withdrawn' : 'sent', createdAt: sent.sentAt! })));
  }
  const impf = types.find((t) => t.category === 'impfung') ?? types.find((t) => t.recallMonths)!;
  await tx.insert(s.recallCampaigns).values({ practiceId: pid, name: `${impf.name} – Auffrischung`, category: impf.category === 'impfung' ? 'impfung' : 'kontrolle', appointmentTypeId: impf.id, monthsSinceLastVisit: 12, channel: 'email', status: 'draft', createdBy: staffIds[0] });

  // ---- data protection examples ----
  await tx.insert(s.dataRequests).values([
    { practiceId: pid, patientId: active[5].id, kind: 'export', status: 'done', handledBy: staffIds[0], requestedAt: new Date(nowMs - 30 * 86_400_000), completedAt: new Date(nowMs - 29 * 86_400_000), result: { records: 23 } },
    { practiceId: pid, patientId: active[9].id, kind: 'export', status: 'open', note: 'Anfrage per Brief eingegangen', requestedAt: new Date(nowMs - 2 * 86_400_000) },
  ]);
  await tx.insert(s.deletionRuns).values([1, 2, 3].map((i) => ({ practiceId: pid, entity: 'appointments', action: 'anonymize', affected: Math.floor(rnd() * 40 + 10), triggeredBy: 'job', ranAt: new Date(nowMs - i * 86_400_000) })));
  await tx.insert(s.patientNotes).values(active.slice(0, 25).map((x) => ({ practiceId: pid, patientId: x.id, authorUserId: pick(staffIds), body: pick(['Bevorzugt Termine am Vormittag.', 'Bitte Rückruf vor Terminänderungen.', 'Benötigt Termin im Erdgeschoss (Rollator).', 'Spricht auch Englisch.', 'Kommt mit Begleitperson.']), createdAt: new Date(nowMs - Math.floor(rnd() * 200) * 86_400_000) })));
  const auditRows: (typeof s.auditEvents.$inferInsert)[] = [];
  for (let i = 0; i < (c.small ? 10 : 160); i++) {
    const a = pick(appts);
    auditRows.push({ practiceId: pid, userId: pick(staffIds), action: pick(['appointment.viewed', 'patient.viewed', 'appointment.created', 'appointment.moved', 'appointment.checked_in', 'auth.login']), entityType: 'appointment', entityId: a.id as string, createdAt: new Date(nowMs - Math.floor(rnd() * 30 * 86_400_000)) });
  }
  await insertMany(tx, s.auditEvents, auditRows);
}
