import { Injectable } from '@nestjs/common';
import { and, asc, eq, gte, lte, sql } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import { AuditService } from '../common/audit.service.js';
import type { AuthUser } from '../common/auth/auth.types.js';
import { conflict, notFound, unprocessable } from '../common/http/problem.js';
import { hashPassword } from '../auth/password.js';
import { DbService, Tx } from '../database/db.service.js';
import * as s from '../database/schema.js';
import { toRange } from '../scheduling/slot-engine.js';
import type * as d from './practice.dto.js';

@Injectable()
export class PracticeService {
  constructor(
    private readonly dbs: DbService,
    private readonly audit: AuditService,
  ) {}

  private log(tx: Tx, u: AuthUser, action: string, entityType: string, entityId?: string, metadata?: Record<string, unknown>) {
    return this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action, entityType, entityId, metadata });
  }

  // ----- practice -----
  async getPractice(u: AuthUser) {
    const [p] = await this.dbs.db.select().from(s.practices).where(eq(s.practices.id, u.pid));
    if (!p) throw notFound('practice');
    return p;
  }

  async updatePractice(u: AuthUser, dto: d.UpdatePracticeDto) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [p] = await tx.update(s.practices).set(dto).where(eq(s.practices.id, u.pid)).returning();
      await this.log(tx, u, 'practice.updated', 'practice', u.pid, { fields: Object.keys(dto) });
      return p;
    });
  }

  // ----- locations -----
  listLocations(u: AuthUser) {
    return this.dbs.tenant(u.pid, (tx) => tx.select().from(s.locations).orderBy(asc(s.locations.name)));
  }
  createLocation(u: AuthUser, dto: d.LocationDto) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [row] = await tx.insert(s.locations).values({ ...dto, practiceId: u.pid }).returning();
      await this.log(tx, u, 'location.created', 'location', row.id);
      return row;
    });
  }
  updateLocation(u: AuthUser, id: string, dto: d.LocationDto) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [row] = await tx.update(s.locations).set(dto).where(eq(s.locations.id, id)).returning();
      if (!row) throw notFound('location');
      await this.log(tx, u, 'location.updated', 'location', id);
      return row;
    });
  }

  // ----- practitioners -----
  listPractitioners(u: AuthUser) {
    return this.dbs.tenant(u.pid, (tx) => tx.select().from(s.practitioners).orderBy(asc(s.practitioners.lastName)));
  }
  async getPractitioner(u: AuthUser, id: string) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [p] = await tx.select().from(s.practitioners).where(eq(s.practitioners.id, id));
      if (!p) throw notFound('practitioner');
      const windows = await tx.select().from(s.workingHours).where(eq(s.workingHours.practitionerId, id)).orderBy(asc(s.workingHours.weekday), asc(s.workingHours.startTime));
      const types = await tx.select({ id: s.appointmentTypes.id, name: s.appointmentTypes.name })
        .from(s.appointmentTypePractitioners)
        .innerJoin(s.appointmentTypes, eq(s.appointmentTypes.id, s.appointmentTypePractitioners.appointmentTypeId))
        .where(eq(s.appointmentTypePractitioners.practitionerId, id));
      return { ...p, workingHours: windows, appointmentTypes: types };
    });
  }
  createPractitioner(u: AuthUser, dto: d.PractitionerDto) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [row] = await tx.insert(s.practitioners).values({ ...dto, practiceId: u.pid }).returning();
      await this.log(tx, u, 'practitioner.created', 'practitioner', row.id);
      return row;
    });
  }
  updatePractitioner(u: AuthUser, id: string, dto: d.UpdatePractitionerDto) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [row] = await tx.update(s.practitioners).set(dto).where(eq(s.practitioners.id, id)).returning();
      if (!row) throw notFound('practitioner');
      await this.log(tx, u, 'practitioner.updated', 'practitioner', id);
      return row;
    });
  }
  replaceWorkingHours(u: AuthUser, practitionerId: string, dto: d.ReplaceWorkingHoursDto) {
    for (const w of dto.windows) if (w.endTime <= w.startTime) throw unprocessable('invalid_window', 'Ende muss nach dem Beginn liegen.');
    return this.dbs.tenant(u.pid, async (tx) => {
      const [p] = await tx.select({ id: s.practitioners.id }).from(s.practitioners).where(eq(s.practitioners.id, practitionerId));
      if (!p) throw notFound('practitioner');
      await tx.delete(s.workingHours).where(eq(s.workingHours.practitionerId, practitionerId));
      if (dto.windows.length) await tx.insert(s.workingHours).values(dto.windows.map((w) => ({ ...w, practitionerId, practiceId: u.pid })));
      await this.log(tx, u, 'working_hours.replaced', 'practitioner', practitionerId, { windows: dto.windows.length });
      return tx.select().from(s.workingHours).where(eq(s.workingHours.practitionerId, practitionerId)).orderBy(asc(s.workingHours.weekday));
    });
  }

  // ----- rooms & devices -----
  listRooms(u: AuthUser) {
    return this.dbs.tenant(u.pid, (tx) => tx.select().from(s.rooms).orderBy(asc(s.rooms.name)));
  }
  createRoom(u: AuthUser, dto: d.RoomDto) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [row] = await tx.insert(s.rooms).values({ ...dto, practiceId: u.pid }).returning();
      await this.log(tx, u, 'room.created', 'room', row.id);
      return row;
    });
  }
  updateRoom(u: AuthUser, id: string, dto: d.UpdateRoomDto) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [row] = await tx.update(s.rooms).set(dto).where(eq(s.rooms.id, id)).returning();
      if (!row) throw notFound('room');
      await this.log(tx, u, 'room.updated', 'room', id);
      return row;
    });
  }
  listDevices(u: AuthUser) {
    return this.dbs.tenant(u.pid, (tx) => tx.select().from(s.devices).orderBy(asc(s.devices.name)));
  }
  createDevice(u: AuthUser, dto: d.DeviceDto) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [row] = await tx.insert(s.devices).values({ ...dto, practiceId: u.pid }).returning();
      await this.log(tx, u, 'device.created', 'device', row.id);
      return row;
    });
  }
  updateDevice(u: AuthUser, id: string, dto: d.UpdateDeviceDto) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [row] = await tx.update(s.devices).set(dto).where(eq(s.devices.id, id)).returning();
      if (!row) throw notFound('device');
      await this.log(tx, u, 'device.updated', 'device', id);
      return row;
    });
  }

  // ----- absences -----
  listAbsences(u: AuthUser, q: d.AbsenceQuery) {
    return this.dbs.tenant(u.pid, (tx) =>
      tx
        .select({
          id: s.absences.id, practitionerId: s.absences.practitionerId, startsAt: s.absences.startsAt, endsAt: s.absences.endsAt,
          reason: s.absences.reason, note: s.absences.note,
          practitionerName: sql<string>`${s.practitioners.title} || ' ' || ${s.practitioners.firstName} || ' ' || ${s.practitioners.lastName}`,
        })
        .from(s.absences)
        .innerJoin(s.practitioners, eq(s.practitioners.id, s.absences.practitionerId))
        .where(and(
          q.from ? gte(s.absences.endsAt, new Date(q.from)) : undefined,
          q.to ? lte(s.absences.startsAt, new Date(q.to)) : undefined,
          q.practitionerId ? eq(s.absences.practitionerId, q.practitionerId) : undefined,
        ))
        .orderBy(asc(s.absences.startsAt)),
    );
  }
  createAbsence(u: AuthUser, dto: d.AbsenceDto) {
    if (new Date(dto.endsAt) <= new Date(dto.startsAt)) throw unprocessable('invalid_period', 'Ende muss nach dem Beginn liegen.');
    return this.dbs.tenant(u.pid, async (tx) => {
      const [p] = await tx.select({ id: s.practitioners.id }).from(s.practitioners).where(eq(s.practitioners.id, dto.practitionerId));
      if (!p) throw notFound('practitioner');
      const [row] = await tx.insert(s.absences).values({ ...dto, startsAt: new Date(dto.startsAt), endsAt: new Date(dto.endsAt), practiceId: u.pid }).returning();
      // Report how many appointments fall into the absence so reception can move them.
      const [{ affected }] = await tx.select({ affected: sql<number>`count(*)::int` }).from(s.appointments).where(and(
        eq(s.appointments.practitionerId, dto.practitionerId),
        sql`${s.appointments.status} in ('pending','confirmed')`,
        sql`tstzrange(${s.appointments.startsAt}, ${s.appointments.endsAt}) && ${toRange(dto.startsAt, dto.endsAt)}::tstzrange`,
      ));
      await this.log(tx, u, 'absence.created', 'absence', row.id, { reason: dto.reason });
      return { ...row, affectedAppointments: affected };
    });
  }
  deleteAbsence(u: AuthUser, id: string) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [row] = await tx.delete(s.absences).where(eq(s.absences.id, id)).returning();
      if (!row) throw notFound('absence');
      await this.log(tx, u, 'absence.deleted', 'absence', id);
    });
  }

  // ----- holidays -----
  async holidays(u: AuthUser, year: number) {
    const p = await this.getPractice(u);
    return this.dbs.db
      .select({ date: s.publicHolidays.date, name: s.publicHolidays.name })
      .from(s.publicHolidays)
      .innerJoin(s.holidayCalendars, eq(s.holidayCalendars.id, s.publicHolidays.calendarId))
      .where(and(eq(s.holidayCalendars.state, p.state), gte(s.publicHolidays.date, `${year}-01-01`), lte(s.publicHolidays.date, `${year}-12-31`)))
      .orderBy(asc(s.publicHolidays.date));
  }

  // ----- display screens -----
  listScreens(u: AuthUser) {
    return this.dbs.tenant(u.pid, (tx) => tx.select().from(s.displayScreens).orderBy(asc(s.displayScreens.name)));
  }
  createScreen(u: AuthUser, dto: d.DisplayScreenDto) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [row] = await tx.insert(s.displayScreens).values({ ...dto, practiceId: u.pid, publicKey: randomBytes(18).toString('base64url') }).returning();
      await this.log(tx, u, 'display.created', 'display_screen', row.id);
      return row;
    });
  }
  deleteScreen(u: AuthUser, id: string) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [row] = await tx.delete(s.displayScreens).where(eq(s.displayScreens.id, id)).returning();
      if (!row) throw notFound('display_screen');
      await this.log(tx, u, 'display.deleted', 'display_screen', id);
    });
  }

  // ----- users of this practice -----
  listMembers(u: AuthUser) {
    return this.dbs.db
      .select({
        membershipId: s.memberships.id, userId: s.users.id, email: s.users.email, firstName: s.users.firstName, lastName: s.users.lastName,
        role: s.memberships.role, practitionerId: s.memberships.practitionerId, isActive: s.users.isActive, isDemo: s.users.isDemo, lastLoginAt: s.users.lastLoginAt,
      })
      .from(s.memberships)
      .innerJoin(s.users, eq(s.users.id, s.memberships.userId))
      .where(eq(s.memberships.practiceId, u.pid))
      .orderBy(asc(s.users.lastName));
  }
  async createMember(u: AuthUser, dto: d.CreateUserDto) {
    const db = this.dbs.db;
    const [exists] = await db.select({ id: s.users.id }).from(s.users).where(eq(s.users.email, dto.email));
    if (exists) throw conflict('email_taken', 'Diese E-Mail-Adresse ist bereits vergeben.');
    const passwordHash = await hashPassword(dto.password);
    return db.transaction(async (tx) => {
      const [user] = await tx.insert(s.users).values({ email: dto.email, firstName: dto.firstName, lastName: dto.lastName, passwordHash }).returning();
      await tx.insert(s.memberships).values({ userId: user.id, practiceId: u.pid, role: dto.role, practitionerId: dto.practitionerId ?? null });
      await tx.execute(sql`select set_config('app.practice_id', ${u.pid}, true)`);
      await this.log(tx, u, 'user.created', 'user', user.id, { role: dto.role });
      return { id: user.id, email: user.email };
    });
  }
  async updateMember(u: AuthUser, userId: string, dto: d.UpdateMemberDto) {
    if (userId === u.sub && dto.role && dto.role !== 'admin') throw unprocessable('self_demote', 'Die eigene Admin-Rolle kann nicht entzogen werden.');
    return this.dbs.db.transaction(async (tx) => {
      const [m] = await tx.select().from(s.memberships).where(and(eq(s.memberships.userId, userId), eq(s.memberships.practiceId, u.pid)));
      if (!m) throw notFound('user');
      if (dto.role || dto.practitionerId !== undefined) {
        await tx.update(s.memberships).set({ role: dto.role ?? m.role, practitionerId: dto.practitionerId === undefined ? m.practitionerId : dto.practitionerId }).where(eq(s.memberships.id, m.id));
      }
      if (dto.isActive !== undefined) await tx.update(s.users).set({ isActive: dto.isActive }).where(eq(s.users.id, userId));
      await tx.execute(sql`select set_config('app.practice_id', ${u.pid}, true)`);
      await this.log(tx, u, 'user.updated', 'user', userId, { ...dto });
      return { ok: true };
    });
  }
}
