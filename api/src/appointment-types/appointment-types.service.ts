import { Injectable } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import { AuditService } from '../common/audit.service.js';
import type { AuthUser } from '../common/auth/auth.types.js';
import { notFound } from '../common/http/problem.js';
import { DbService, Tx } from '../database/db.service.js';
import * as s from '../database/schema.js';
import type * as d from './appointment-types.dto.js';

@Injectable()
export class AppointmentTypesService {
  constructor(
    private readonly dbs: DbService,
    private readonly audit: AuditService,
  ) {}

  /** Types with their booking rule, quotas and practitioners, in one round trip per table. */
  static async loadAll(tx: Tx) {
    // One transaction = one connection: queries run one after another.
    const types = await tx.select().from(s.appointmentTypes).orderBy(asc(s.appointmentTypes.name));
    const rules = await tx.select().from(s.bookingRules);
    const quotas = await tx.select().from(s.dailyQuotas);
    const links = await tx.select().from(s.appointmentTypePractitioners);
    return types.map((t) => ({
      ...t,
      rule: rules.find((r) => r.appointmentTypeId === t.id) ?? null,
      quotas: quotas.filter((q) => q.appointmentTypeId === t.id),
      practitionerIds: links.filter((l) => l.appointmentTypeId === t.id).map((l) => l.practitionerId),
    }));
  }

  list(u: AuthUser) {
    return this.dbs.tenant(u.pid, (tx) => AppointmentTypesService.loadAll(tx));
  }

  async get(u: AuthUser, id: string) {
    const all = await this.list(u);
    const t = all.find((x) => x.id === id);
    if (!t) throw notFound('appointment_type');
    return t;
  }

  create(u: AuthUser, dto: d.AppointmentTypeDto) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [t] = await tx.insert(s.appointmentTypes).values({ ...dto, practiceId: u.pid }).returning();
      await tx.insert(s.bookingRules).values({ practiceId: u.pid, appointmentTypeId: t.id });
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'appointment_type.created', entityType: 'appointment_type', entityId: t.id });
      return t;
    });
  }

  update(u: AuthUser, id: string, dto: d.UpdateAppointmentTypeDto) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [t] = await tx.update(s.appointmentTypes).set(dto).where(eq(s.appointmentTypes.id, id)).returning();
      if (!t) throw notFound('appointment_type');
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'appointment_type.updated', entityType: 'appointment_type', entityId: id });
      return t;
    });
  }

  putRule(u: AuthUser, typeId: string, dto: d.BookingRuleDto) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [t] = await tx.select({ id: s.appointmentTypes.id }).from(s.appointmentTypes).where(eq(s.appointmentTypes.id, typeId));
      if (!t) throw notFound('appointment_type');
      const [r] = await tx
        .insert(s.bookingRules)
        .values({ ...dto, appointmentTypeId: typeId, practiceId: u.pid })
        .onConflictDoUpdate({ target: s.bookingRules.appointmentTypeId, set: { ...dto, updatedAt: new Date() } })
        .returning();
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'booking_rule.updated', entityType: 'appointment_type', entityId: typeId, metadata: { ...dto } });
      return r;
    });
  }

  addQuota(u: AuthUser, typeId: string, dto: d.QuotaDto) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [t] = await tx.select({ id: s.appointmentTypes.id }).from(s.appointmentTypes).where(eq(s.appointmentTypes.id, typeId));
      if (!t) throw notFound('appointment_type');
      const [q] = await tx.insert(s.dailyQuotas).values({ practiceId: u.pid, appointmentTypeId: typeId, weekday: dto.weekday ?? null, maxPerDay: dto.maxPerDay }).returning();
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'quota.created', entityType: 'appointment_type', entityId: typeId });
      return q;
    });
  }

  deleteQuota(u: AuthUser, quotaId: string) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [q] = await tx.delete(s.dailyQuotas).where(eq(s.dailyQuotas.id, quotaId)).returning();
      if (!q) throw notFound('quota');
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'quota.deleted', entityType: 'appointment_type', entityId: q.appointmentTypeId });
    });
  }

  assignPractitioners(u: AuthUser, typeId: string, dto: d.AssignPractitionersDto) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [t] = await tx.select({ id: s.appointmentTypes.id }).from(s.appointmentTypes).where(eq(s.appointmentTypes.id, typeId));
      if (!t) throw notFound('appointment_type');
      await tx.delete(s.appointmentTypePractitioners).where(eq(s.appointmentTypePractitioners.appointmentTypeId, typeId));
      if (dto.practitionerIds.length) {
        // RLS WITH CHECK + FK make it impossible to link another practice's practitioner.
        await tx.insert(s.appointmentTypePractitioners).values(dto.practitionerIds.map((p) => ({ practiceId: u.pid, appointmentTypeId: typeId, practitionerId: p })));
      }
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'appointment_type.practitioners', entityType: 'appointment_type', entityId: typeId });
      return { practitionerIds: dto.practitionerIds };
    });
  }
}
