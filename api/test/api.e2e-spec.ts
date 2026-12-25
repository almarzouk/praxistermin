import type { INestApplication } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { DateTime } from 'luxon';
import request from 'supertest';
import { createApp } from '../src/bootstrap.js';
import { runMigrations } from '../src/database/migrate.js';
import { DbService } from '../src/database/db.service.js';
import { RemindersService } from '../src/appointments/reminders.service.js';
import { seedDemo } from '../src/seed/seed.js';

const STAFF = 'Test-Staff-Password-1';
const DEMO = 'Test-Demo-Password-1';
let app: INestApplication;
let dbs: DbService;
let server: ReturnType<INestApplication['getHttpServer']>;

const login = async (email: string, password = STAFF) => {
  const agent = request.agent(server);
  const res = await agent.post('/api/v1/auth/login').send({ email, password });
  expect(res.status).toBe(200);
  return agent;
};

async function firstSlot(slug: string, typeName: string, daysAhead = 3) {
  const info = await request(server).get(`/api/v1/public/practices/${slug}`).expect(200);
  const type = info.body.appointmentTypes.find((t: { name: string }) => t.name === typeName);
  const from = DateTime.now().plus({ days: daysAhead }).toISODate();
  const to = DateTime.now().plus({ days: daysAhead + 10 }).toISODate();
  const slots = await request(server).get(`/api/v1/public/practices/${slug}/slots`).query({ appointmentTypeId: type.id, from, to }).expect(200);
  expect(slots.body.length).toBeGreaterThan(0);
  return { type, slot: slots.body[0] as { start: string; practitionerId: string } };
}

const patient = (n: string) => ({ firstName: `Test${n}`, lastName: 'Patient', birthDate: '1980-02-03', email: `test${n}@mail.example`, insuranceType: 'gkv' });

beforeAll(async () => {
  await runMigrations(process.env.DATABASE_URL!);
  dbs = new DbService();
  await seedDemo(dbs, { staffPassword: STAFF, ownerPassword: STAFF, demoPassword: DEMO, small: true });
  app = await createApp();
  await app.init();
  server = app.getHttpServer();
});

afterAll(async () => {
  await app?.close();
  await dbs?.onModuleDestroy();
});

describe('authentication', () => {
  it('rejects wrong passwords with one generic message', async () => {
    const a = await request(server).post('/api/v1/auth/login').send({ email: 'verwaltung@praxis-lindenhof.example', password: 'falsch' });
    const b = await request(server).post('/api/v1/auth/login').send({ email: 'niemand@praxis-lindenhof.example', password: 'falsch' });
    expect(a.status).toBe(401);
    expect(b.body.code).toBe(a.body.code);
  });

  it('rotates refresh tokens and revokes the family on reuse', async () => {
    const res = await request(server).post('/api/v1/auth/login').send({ email: 'julia.meyer@praxis-lindenhof.example', password: STAFF });
    const cookie = (res.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('pt_refresh='))!.split(';')[0];
    const first = await request(server).post('/api/v1/auth/refresh').set('Cookie', cookie);
    expect(first.status).toBe(200);
    const reuse = await request(server).post('/api/v1/auth/refresh').set('Cookie', cookie);
    expect(reuse.status).toBe(401);
    const rotated = (first.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('pt_refresh='))!.split(';')[0];
    expect((await request(server).post('/api/v1/auth/refresh').set('Cookie', rotated)).status).toBe(401);
  });

  it('requires a login for staff routes', async () => {
    expect((await request(server).get('/api/v1/patients')).status).toBe(401);
  });
});

describe('permissions and isolation', () => {
  it('blocks every write of a demo account in the backend', async () => {
    const demo = await login('demo.verwaltung@praxis-lindenhof.example', DEMO);
    const res = await demo.post('/api/v1/patients').send({ firstName: 'A', lastName: 'B', birthDate: '1990-01-01', insuranceType: 'gkv' });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('demo_read_only');
    expect((await demo.get('/api/v1/patients')).status).toBe(200);
  });

  it('keeps practices apart even when an id from another practice is guessed', async () => {
    const ortho = await login('sarah.koch@ortho-nordstadt.example');
    const list = await ortho.get('/api/v1/patients').expect(200);
    const orthoPatient = list.body.items[0].id;
    const lindenhof = await login('julia.meyer@praxis-lindenhof.example');
    expect((await lindenhof.get(`/api/v1/patients/${orthoPatient}`)).status).toBe(404);
    const today = DateTime.now().toISODate();
    const cal = await ortho.get('/api/v1/calendar').query({ from: today, to: DateTime.now().plus({ days: 5 }).toISODate() }).expect(200);
    const orthoAppt = cal.body.appointments[0].id;
    expect((await lindenhof.get(`/api/v1/appointments/${orthoAppt}`)).status).toBe(404);
    expect((await lindenhof.post(`/api/v1/appointments/${orthoAppt}/cancel`).send({})).status).toBe(404);
  });

  it('enforces roles: reception cannot open reports, doctors only see their own day', async () => {
    const mfa = await login('julia.meyer@praxis-lindenhof.example');
    expect((await mfa.get('/api/v1/reports/overview').query({ from: '2026-01-01', to: '2026-01-31' })).status).toBe(403);
    const doc = await login('a.lindner@praxis-lindenhof.example');
    const me = await doc.get('/api/v1/me').expect(200);
    const cal = await doc.get('/api/v1/calendar').query({ from: DateTime.now().toISODate(), to: DateTime.now().plus({ days: 7 }).toISODate() }).expect(200);
    expect(cal.body.appointments.every((a: { practitionerId: string }) => a.practitionerId === me.body.practitionerId)).toBe(true);
  });

  it('rejects requests from a foreign origin', async () => {
    const mfa = await login('julia.meyer@praxis-lindenhof.example');
    const res = await mfa.post('/api/v1/patients').set('Origin', 'https://evil.example').send({ firstName: 'A', lastName: 'B', birthDate: '1990-01-01', insuranceType: 'gkv' });
    expect(res.status).toBe(403);
  });
});

describe('start page', () => {
  const today = DateTime.now().setZone('Europe/Berlin');
  const range = { from: today.minus({ days: 9 }).toISODate()!, to: today.toISODate()! };

  it('counts like the calendar and keeps practices apart', async () => {
    const mfa = await login('julia.meyer@praxis-lindenhof.example');
    const ortho = await login('sarah.koch@ortho-nordstadt.example');
    const series = await mfa.get('/api/v1/dashboard/series').query(range).expect(200);
    const cal = await mfa.get('/api/v1/calendar').query(range).expect(200);
    const sum = (rows: { appointments: number }[]) => rows.reduce((a, b) => a + b.appointments, 0);
    expect(sum(series.body.days)).toBe(cal.body.appointments.length);
    expect(sum(series.body.types)).toBe(cal.body.appointments.length);
    expect(sum(series.body.hours)).toBe(cal.body.appointments.length);

    const other = await ortho.get('/api/v1/dashboard/series').query(range).expect(200);
    const own = new Set(series.body.days.map((d: { practitionerId: string }) => d.practitionerId));
    expect(other.body.days.some((d: { practitionerId: string }) => own.has(d.practitionerId))).toBe(false);
    // A foreign doctor id simply finds nothing.
    const foreign = await mfa.get('/api/v1/dashboard/series').query({ ...range, practitionerId: other.body.days[0].practitionerId }).expect(200);
    expect(foreign.body.days).toEqual([]);
  });

  it('shows one day with waiting room times and the neighbouring practice days', async () => {
    const mfa = await login('julia.meyer@praxis-lindenhof.example');
    const series = await mfa.get('/api/v1/dashboard/series').query(range).expect(200);
    const date = series.body.days.find((d: { done: number }) => d.done > 0).date as string;
    const day = await mfa.get('/api/v1/dashboard/day').query({ date }).expect(200);
    const cal = await mfa.get('/api/v1/calendar').query({ from: date, to: date }).expect(200);
    expect(day.body.appointments.map((a: { id: string }) => a.id).sort()).toEqual(cal.body.appointments.map((a: { id: string }) => a.id).sort());
    expect(day.body.hours.length).toBeGreaterThan(0);
    expect(day.body.next > date).toBe(true);
    const done = day.body.appointments.find((a: { status: string }) => a.status === 'done');
    expect(done.arrivedAt < done.calledAt).toBe(true);
  });

  it('gives doctors their own figures only and refuses strangers and bad ranges', async () => {
    const doc = await login('a.lindner@praxis-lindenhof.example');
    const mine = (await doc.get('/api/v1/me').expect(200)).body.practitionerId;
    const mfa = await login('julia.meyer@praxis-lindenhof.example');
    const all = await mfa.get('/api/v1/dashboard/series').query(range).expect(200);
    const colleague = all.body.days.find((d: { practitionerId: string }) => d.practitionerId !== mine).practitionerId;
    const series = await doc.get('/api/v1/dashboard/series').query({ ...range, practitionerId: colleague }).expect(200);
    const day = await doc.get('/api/v1/dashboard/day').query({ date: series.body.days.find((d: { appointments: number }) => d.appointments > 0).date }).expect(200);
    for (const rows of [series.body.days, series.body.types, series.body.hours, day.body.appointments, day.body.hours])
      expect(rows.length > 0 && rows.every((r: { practitionerId: string }) => r.practitionerId === mine)).toBe(true);
    expect((await request(server).get('/api/v1/dashboard/series').query(range)).status).toBe(401);
    expect((await request(server).get('/api/v1/dashboard/day').query({ date: range.to })).status).toBe(401);
    expect((await doc.get('/api/v1/dashboard/series').query({ from: range.to, to: range.from })).status).toBe(422);
    expect((await doc.get('/api/v1/dashboard/series').query({ from: '2025-01-01', to: '2026-01-01' })).status).toBe(422);
    expect((await doc.get('/api/v1/dashboard/day').query({ date: '2026-02-31' })).status).toBe(422);
    for (const path of ['dashboard/series', 'calendar']) expect((await doc.get(`/api/v1/${path}`).query({ from: '2026-02-31', to: '2026-03-02' })).status).toBe(422);
  });
});

describe('online booking', () => {
  it('lets exactly one of two simultaneous bookings for the same slot succeed', async () => {
    const { type, slot } = await firstSlot('lindenhof', 'Impfung');
    const body = (n: string) => ({ appointmentTypeId: type.id, practitionerId: slot.practitionerId, start: slot.start, isNewPatient: true, patient: patient(n), consents: { reminderEmail: true, reminderSms: false, recallEmail: false }, privacyNoticeAccepted: true });
    const results = await Promise.all([1, 2, 3].map((n) => request(server).post('/api/v1/public/practices/lindenhof/bookings').send(body(`race${n}`))));
    expect(results.filter((r) => r.status === 202)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(2);
  });

  it('runs the confirm → manage → cancel flow and rejects a tampered token', async () => {
    const { type, slot } = await firstSlot('lindenhof', 'Impfung', 5);
    const res = await request(server).post('/api/v1/public/practices/lindenhof/bookings').send({ appointmentTypeId: type.id, practitionerId: slot.practitionerId, start: slot.start, isNewPatient: true, patient: patient('flow'), consents: { reminderEmail: false, reminderSms: false, recallEmail: false }, privacyNoticeAccepted: true }).expect(202);
    expect(res.body.demoMessage.body).not.toContain('Impfung'); // no health information in messages
    const token = /bestaetigen\/([\w-]+)/.exec(res.body.demoMessage.body)![1];
    const confirmed = await request(server).post('/api/v1/public/practices/lindenhof/bookings/confirm').send({ token }).expect(200);
    const manage = confirmed.body.manageToken as string;
    await request(server).get(`/api/v1/public/practices/lindenhof/appointments/${manage}`).expect(200);
    const tampered = manage.slice(0, -2) + (manage.endsWith('AA') ? 'BB' : 'AA');
    expect((await request(server).get(`/api/v1/public/practices/lindenhof/appointments/${tampered}`)).status).toBe(404);
    // a token of one practice does not work under another practice's address
    expect((await request(server).get(`/api/v1/public/practices/ortho-nordstadt/appointments/${manage}`)).status).toBe(404);
    const cancelled = await request(server).post(`/api/v1/public/practices/lindenhof/appointments/${manage}/cancel`).send({}).expect(200);
    expect(cancelled.body.status).toBe('cancelled');
  });

  it('applies booking rules in the backend', async () => {
    const info = await request(server).get('/api/v1/public/practices/lindenhof').expect(200);
    const kont = info.body.appointmentTypes.find((t: { name: string }) => t.name === 'Kontrolltermin');
    const slots = await request(server).get('/api/v1/public/practices/lindenhof/slots').query({ appointmentTypeId: kont.id, from: DateTime.now().plus({ days: 3 }).toISODate(), to: DateTime.now().plus({ days: 12 }).toISODate() }).expect(200);
    const res = await request(server).post('/api/v1/public/practices/lindenhof/bookings').send({ appointmentTypeId: kont.id, practitionerId: slots.body[0].practitionerId, start: slots.body[0].start, isNewPatient: true, patient: patient('rule'), consents: { reminderEmail: false, reminderSms: false, recallEmail: false }, privacyNoticeAccepted: true });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('new_patients_not_allowed');
    const ekg = (await request(server).get('/api/v1/public/practices/lindenhof').expect(200)).body.appointmentTypes.find((t: { name: string }) => t.name === 'Belastungs-EKG');
    expect(ekg).toBeUndefined(); // not online bookable, so not even offered
  });

  it('gives the same answer whether or not the patient is already known', async () => {
    const { type, slot } = await firstSlot('ortho-nordstadt', 'Erstuntersuchung', 6);
    const res = await request(server).post('/api/v1/public/practices/ortho-nordstadt/bookings').send({ appointmentTypeId: type.id, practitionerId: slot.practitionerId, start: slot.start, isNewPatient: true, patient: patient('known'), consents: { reminderEmail: false, reminderSms: false, recallEmail: false }, privacyNoticeAccepted: true });
    expect(res.status).toBe(202);
    expect(Object.keys(res.body).sort()).toEqual(['demoMessage', 'status']);
  });
});

describe('reminders and consent', () => {
  it('sends a reminder only with a valid consent for that channel, checked at send time', async () => {
    const mfa = await login('julia.meyer@praxis-lindenhof.example');
    const created = await mfa.post('/api/v1/patients').send({ firstName: 'Rita', lastName: 'Reminder', birthDate: '1970-05-05', insuranceType: 'gkv', email: 'rita@mail.example' }).expect(201);
    const types = await mfa.get('/api/v1/appointment-types').expect(200);
    const impf = types.body.find((t: { name: string }) => t.name === 'Impfung');
    const tomorrow = DateTime.now().plus({ days: 1 }).toISODate();
    const slots = await mfa.get('/api/v1/slots').query({ appointmentTypeId: impf.id, from: tomorrow, to: DateTime.now().plus({ days: 8 }).toISODate() }).expect(200);
    const slot = slots.body[0];
    const appt = await mfa.post('/api/v1/appointments').send({ appointmentTypeId: impf.id, practitionerId: slot.practitionerId, patientId: created.body.id, start: slot.start, source: 'phone' }).expect(201);
    const list = await mfa.get('/api/v1/patients').query({ q: 'Reminder' }).expect(200);
    const listed = list.body.items.find((p: { id: string }) => p.id === created.body.id);
    expect(listed).toMatchObject({ email: 'rita@mail.example', mobile: null });
    expect(new Date(listed.nextAppointment).getTime()).toBe(new Date(slot.start).getTime());
    await mfa.post(`/api/v1/patients/${created.body.id}/consents`).send({ purpose: 'reminder', channel: 'email', granted: true }).expect(200);
    await mfa.post(`/api/v1/patients/${created.body.id}/consents`).send({ purpose: 'reminder', channel: 'email', granted: false }).expect(200);
    await app.get(RemindersService).scan(new Date(new Date(slot.start).getTime() - 23 * 3600_000));
    const detail = await mfa.get(`/api/v1/appointments/${appt.body.id}`).expect(200);
    const reminder = detail.body.notifications.find((n: { kind: string }) => n.kind === 'reminder');
    expect(reminder.status).toBe('skipped');
    expect(reminder.skipReason).toBe('no_consent');
  });
});

describe('waiting room', () => {
  it('checks in, calls, treats and finishes a patient; the public screen shows the number only', async () => {
    const mfa = await login('julia.meyer@praxis-lindenhof.example');
    const me = await mfa.get('/api/v1/me').expect(200);
    const pid = me.body.practiceId;
    // a confirmed appointment that started a minute ago, inserted directly to be independent of the clock
    const id = await dbs.tenant(pid, async (tx) => {
      const r = await tx.execute<{ id: string }>(sql`
        insert into appointments (practice_id, location_id, appointment_type_id, practitioner_id, patient_id, starts_at, ends_at, status, source)
        select ${pid}, p.location_id, t.id, p.id, (select id from patients where anonymized_at is null limit 1), now() - interval '1 minute', now() + interval '9 minutes', 'confirmed', 'phone'
        from practitioners p, appointment_types t where t.code = 'AKUT' and p.last_name = 'Lindner' returning id`);
      return r.rows[0].id;
    });
    const q = await mfa.post('/api/v1/check-ins').send({ appointmentId: id }).expect(201);
    expect(q.body.callNumber).toBeGreaterThan(0);
    const doc = await login('a.lindner@praxis-lindenhof.example');
    await doc.post('/api/v1/queue/call-next').send({}).expect(200);
    await doc.post(`/api/v1/queue/${q.body.id}/start`).expect(200);
    await doc.post(`/api/v1/queue/${q.body.id}/finish`).expect(200);
    const detail = await mfa.get(`/api/v1/appointments/${id}`).expect(200);
    expect(detail.body.status).toBe('done');
    const screen = await request(server).get('/api/v1/public/display/demo-lindenhof-main').expect(200);
    expect(JSON.stringify(screen.body)).not.toMatch(/Patient|Lindner/);
  });
});

describe('recall', () => {
  it('sends only to consenting patients and stops after withdrawal', async () => {
    const admin = await login('verwaltung@praxis-lindenhof.example');
    const types = await admin.get('/api/v1/appointment-types').expect(200);
    const kont = types.body.find((t: { name: string }) => t.name === 'Gesundheits-Check-up');
    // a patient who consented to recall by e-mail and was last seen 14 months ago
    const rp = await admin.post('/api/v1/patients').send({ firstName: 'Rolf', lastName: 'Recall', birthDate: '1960-01-01', insuranceType: 'gkv', email: 'rolf@mail.example' }).expect(201);
    await admin.post(`/api/v1/patients/${rp.body.id}/consents`).send({ purpose: 'recall', channel: 'email', granted: true }).expect(200);
    await dbs.tenant(rp.body.practiceId, (tx) => tx.execute(sql`update patients set last_visit_at = now() - interval '14 months' where id = ${rp.body.id}`));
    const c = await admin.post('/api/v1/recall-campaigns').send({ name: 'Test-Recall', category: 'vorsorge', appointmentTypeId: kont.id, monthsSinceLastVisit: 1, channel: 'email' }).expect(201);
    const started = await admin.post(`/api/v1/recall-campaigns/${c.body.id}/send`).expect(202);
    const detail = await admin.get(`/api/v1/recall-campaigns/${c.body.id}`).expect(200);
    expect(detail.body.targets.length).toBe(started.body.targets);
    for (const t of detail.body.targets) {
      const p = await admin.get(`/api/v1/patients/${t.patientId}`).expect(200);
      expect(p.body.consents.some((x: { purpose: string; channel: string; withdrawnAt: string | null }) => x.purpose === 'recall' && x.channel === 'email' && !x.withdrawnAt)).toBe(true);
    }
    // the patient opts out through the link in the message: consent is withdrawn at once
    const out = await admin.get('/api/v1/notifications').query({ kind: 'recall_invite', pageSize: 1 }).expect(200);
    const token = /recall\/([\w-]+)/.exec(out.body.items[0].body)![1];
    await request(server).post(`/api/v1/public/practices/lindenhof/recall/${token}/opt-out`).expect(200);
    const p = await admin.get(`/api/v1/patients/${out.body.items[0].patientId}`).expect(200);
    expect(p.body.consents.filter((x: { purpose: string; withdrawnAt: string | null }) => x.purpose === 'recall' && !x.withdrawnAt)).toHaveLength(0);
    const second = await admin.post('/api/v1/recall-campaigns').send({ name: 'Test-Recall 2', category: 'vorsorge', appointmentTypeId: kont.id, monthsSinceLastVisit: 1, channel: 'email' }).expect(201);
    await admin.post(`/api/v1/recall-campaigns/${second.body.id}/send`).expect(202);
    const d2 = await admin.get(`/api/v1/recall-campaigns/${second.body.id}`).expect(200);
    expect(d2.body.targets.some((t: { patientId: string }) => t.patientId === out.body.items[0].patientId)).toBe(false);
  });
});
