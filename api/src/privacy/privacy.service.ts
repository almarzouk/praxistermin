import { Injectable, OnModuleInit } from '@nestjs/common';
import { and, desc, eq, inArray, isNull, lt, sql } from 'drizzle-orm';
import { AuditService } from '../common/audit.service.js';
import type { AuthUser } from '../common/auth/auth.types.js';
import { notFound } from '../common/http/problem.js';
import { offset, Page, PageQuery } from '../common/http/pagination.js';
import { DbService, Tx } from '../database/db.service.js';
import * as s from '../database/schema.js';
import { JobsService } from '../jobs/jobs.service.js';

export const RETENTION_ENTITIES = ['appointments', 'notifications', 'waitlist', 'audit_events'] as const;

@Injectable()
export class PrivacyService implements OnModuleInit {
  constructor(
    private readonly dbs: DbService,
    private readonly jobs: JobsService,
    private readonly audit: AuditService,
  ) {}

  onModuleInit() {
    this.jobs.register('retention.run', () => this.runAll('job'), '40 3 * * *');
  }

  // ----- audit log -----
  async auditEvents(u: AuthUser, q: PageQuery & { action?: string; entityType?: string }): Promise<Page<unknown>> {
    return this.dbs.tenant(u.pid, async (tx) => {
      const where = and(
        q.action ? sql`${s.auditEvents.action} like ${q.action + '%'}` : undefined,
        q.entityType ? eq(s.auditEvents.entityType, q.entityType) : undefined,
      );
      const items = await tx
        .select({
          id: s.auditEvents.id, action: s.auditEvents.action, entityType: s.auditEvents.entityType, entityId: s.auditEvents.entityId, createdAt: s.auditEvents.createdAt, metadata: s.auditEvents.metadata,
          userName: sql<string | null>`(select first_name || ' ' || last_name from users where users.id = ${s.auditEvents.userId})`,
        })
        .from(s.auditEvents)
        .where(where)
        .orderBy(desc(s.auditEvents.createdAt))
        .limit(q.pageSize)
        .offset(offset(q));
      const [{ total }] = await tx.select({ total: sql<number>`count(*)::int` }).from(s.auditEvents).where(where);
      return { items, total, page: q.page, pageSize: q.pageSize };
    });
  }

  // ----- retention -----
  retentionRules(u: AuthUser) {
    return this.dbs.tenant(u.pid, (tx) => tx.select().from(s.retentionRules).orderBy(s.retentionRules.entity));
  }

  putRetentionRule(u: AuthUser, entity: string, dto: { keepDays: number; action: 'anonymize' | 'delete' }) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [r] = await tx
        .insert(s.retentionRules)
        .values({ practiceId: u.pid, entity, ...dto })
        .onConflictDoUpdate({ target: [s.retentionRules.practiceId, s.retentionRules.entity], set: dto })
        .returning();
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'retention.updated', entityType: 'retention_rule', entityId: r.id, metadata: { entity, ...dto } });
      return r;
    });
  }

  deletionRuns(u: AuthUser) {
    return this.dbs.tenant(u.pid, (tx) => tx.select().from(s.deletionRuns).orderBy(desc(s.deletionRuns.ranAt)).limit(100));
  }

  /**
   * Applies the practice's retention rules. Appointment rows past the limit lose their link to the
   * patient (statistics stay correct); messages and waitlist entries are deleted.
   */
  async apply(tx: Tx, practiceId: string, triggeredBy: string) {
    const rules = await tx.select().from(s.retentionRules);
    const results: { entity: string; affected: number }[] = [];
    for (const r of rules) {
      const cutoff = new Date(Date.now() - r.keepDays * 86_400_000);
      let affected = 0;
      if (r.entity === 'appointments') {
        const rows = await tx
          .update(s.appointments)
          .set({ patientId: null, orgNote: null, anonymizedAt: new Date() })
          .where(and(lt(s.appointments.endsAt, cutoff), isNull(s.appointments.anonymizedAt), inArray(s.appointments.status, ['done', 'no_show', 'cancelled'])))
          .returning({ id: s.appointments.id });
        affected = rows.length;
        if (rows.length) await tx.delete(s.bookingTokens).where(inArray(s.bookingTokens.appointmentId, rows.map((x) => x.id)));
      } else if (r.entity === 'notifications') {
        affected = (await tx.delete(s.notifications).where(lt(s.notifications.createdAt, cutoff)).returning({ id: s.notifications.id })).length;
      } else if (r.entity === 'waitlist') {
        affected = (await tx.delete(s.waitlistEntries).where(and(lt(s.waitlistEntries.createdAt, cutoff), inArray(s.waitlistEntries.status, ['booked', 'expired', 'cancelled']))).returning({ id: s.waitlistEntries.id })).length;
      } else if (r.entity === 'audit_events') {
        affected = (await tx.delete(s.auditEvents).where(lt(s.auditEvents.createdAt, cutoff)).returning({ id: s.auditEvents.id })).length;
      }
      await tx.insert(s.deletionRuns).values({ practiceId, entity: r.entity, action: r.action, affected, triggeredBy });
      results.push({ entity: r.entity, affected });
    }
    return results;
  }

  async runAll(triggeredBy: string) {
    const practices = await this.dbs.db.select({ id: s.practices.id }).from(s.practices);
    for (const p of practices) await this.dbs.tenant(p.id, (tx) => this.apply(tx, p.id, triggeredBy));
    return { practices: practices.length };
  }

  runNow(u: AuthUser) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const res = await this.apply(tx, u.pid, u.sub);
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'retention.run', entityType: 'practice', entityId: u.pid, metadata: { results: res } });
      return res;
    });
  }

  // ----- data subject requests -----
  dataRequests(u: AuthUser) {
    return this.dbs.tenant(u.pid, (tx) =>
      tx
        .select({
          id: s.dataRequests.id, kind: s.dataRequests.kind, status: s.dataRequests.status, note: s.dataRequests.note, requestedAt: s.dataRequests.requestedAt, completedAt: s.dataRequests.completedAt,
          patientId: s.dataRequests.patientId, patientName: sql<string | null>`(select last_name || ', ' || first_name from patients where patients.id = ${s.dataRequests.patientId})`,
        })
        .from(s.dataRequests)
        .orderBy(desc(s.dataRequests.requestedAt)),
    );
  }

  createDataRequest(u: AuthUser, dto: { patientId: string; kind: 'export' | 'erasure'; note?: string }) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [p] = await tx.select({ id: s.patients.id }).from(s.patients).where(eq(s.patients.id, dto.patientId));
      if (!p) throw notFound('patient');
      const [r] = await tx.insert(s.dataRequests).values({ practiceId: u.pid, ...dto }).returning();
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'data_request.created', entityType: 'data_request', entityId: r.id });
      return r;
    });
  }

  closeDataRequest(u: AuthUser, id: string, dto: { status: 'done' | 'rejected'; note?: string }) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [r] = await tx.update(s.dataRequests).set({ status: dto.status, note: dto.note, handledBy: u.sub, completedAt: new Date() }).where(eq(s.dataRequests.id, id)).returning();
      if (!r) throw notFound('data_request');
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: `data_request.${dto.status}`, entityType: 'data_request', entityId: id });
      return r;
    });
  }

  // ----- consent texts (versioned) -----
  consentTexts(u: AuthUser) {
    return this.dbs.tenant(u.pid, (tx) => tx.select().from(s.consentTexts).orderBy(s.consentTexts.purpose, s.consentTexts.channel, desc(s.consentTexts.version)));
  }

  /** A new version replaces the current one; existing consents keep pointing at the version they agreed to. */
  newConsentVersion(u: AuthUser, dto: { purpose: 'reminder' | 'recall' | 'privacy_notice'; channel?: 'email' | 'sms' | null; body: string; bodyEn: string }) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const channelCond = dto.channel ? eq(s.consentTexts.channel, dto.channel) : isNull(s.consentTexts.channel);
      const [{ v }] = await tx.select({ v: sql<number>`coalesce(max(${s.consentTexts.version}), 0)::int` }).from(s.consentTexts).where(and(eq(s.consentTexts.purpose, dto.purpose), channelCond));
      await tx.update(s.consentTexts).set({ isCurrent: false }).where(and(eq(s.consentTexts.purpose, dto.purpose), channelCond));
      const [t] = await tx.insert(s.consentTexts).values({ practiceId: u.pid, purpose: dto.purpose, channel: dto.channel ?? null, version: v + 1, body: dto.body, bodyEn: dto.bodyEn, isCurrent: true }).returning();
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'consent_text.versioned', entityType: 'consent_text', entityId: t.id, metadata: { version: t.version } });
      return t;
    });
  }
}
