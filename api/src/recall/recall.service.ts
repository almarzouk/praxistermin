import { Injectable, OnModuleInit } from '@nestjs/common';
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { AuditService } from '../common/audit.service.js';
import type { AuthUser } from '../common/auth/auth.types.js';
import { hashToken, newToken } from '../common/crypto.js';
import { notFound, unprocessable } from '../common/http/problem.js';
import { env } from '../config/env.js';
import { DbService, Tx } from '../database/db.service.js';
import * as s from '../database/schema.js';
import { JobsService } from '../jobs/jobs.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';

export interface CampaignInput {
  name: string;
  category: 'vorsorge' | 'impfung' | 'kontrolle';
  appointmentTypeId: string;
  monthsSinceLastVisit: number;
  channel: 'email' | 'sms';
}

@Injectable()
export class RecallService implements OnModuleInit {
  constructor(
    private readonly dbs: DbService,
    private readonly jobs: JobsService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  onModuleInit() {
    this.jobs.register('recall.send', (d: { practiceId: string; campaignId: string }) => this.sendCampaign(d.practiceId, d.campaignId));
  }

  /**
   * Patients eligible for a campaign: active recall consent on exactly this channel, last visit at
   * least N months ago, and no open future appointment.
   */
  private eligibleSql(c: { monthsSinceLastVisit: number; channel: 'email' | 'sms' }) {
    return sql`
      select p.id from patients p
      where p.anonymized_at is null and p.merged_into_id is null
        and p.last_visit_at is not null
        and p.last_visit_at < now() - make_interval(months => ${c.monthsSinceLastVisit})
        and exists (select 1 from consents c where c.patient_id = p.id and c.purpose = 'recall' and c.channel = ${c.channel} and c.withdrawn_at is null)
        and not exists (select 1 from appointments a where a.patient_id = p.id and a.starts_at > now() and a.status in ('pending','confirmed'))`;
  }

  list(u: AuthUser) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const rows = await tx
        .select({
          id: s.recallCampaigns.id, name: s.recallCampaigns.name, category: s.recallCampaigns.category, channel: s.recallCampaigns.channel,
          status: s.recallCampaigns.status, monthsSinceLastVisit: s.recallCampaigns.monthsSinceLastVisit, sentAt: s.recallCampaigns.sentAt, createdAt: s.recallCampaigns.createdAt,
          typeName: s.appointmentTypes.name,
          targets: sql<number>`(select count(*)::int from recall_targets t where t.campaign_id = ${s.recallCampaigns.id})`,
          sent: sql<number>`(select count(*)::int from recall_targets t where t.campaign_id = ${s.recallCampaigns.id} and t.status in ('sent','booked'))`,
          booked: sql<number>`(select count(*)::int from recall_targets t where t.campaign_id = ${s.recallCampaigns.id} and t.status = 'booked')`,
          optedOut: sql<number>`(select count(*)::int from recall_targets t where t.campaign_id = ${s.recallCampaigns.id} and t.status = 'opted_out')`,
        })
        .from(s.recallCampaigns)
        .innerJoin(s.appointmentTypes, eq(s.appointmentTypes.id, s.recallCampaigns.appointmentTypeId))
        .orderBy(desc(s.recallCampaigns.createdAt));
      return rows;
    });
  }

  get(u: AuthUser, id: string) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [c] = await tx.select().from(s.recallCampaigns).where(eq(s.recallCampaigns.id, id));
      if (!c) throw notFound('campaign');
      const targets = await tx
        .select({ id: s.recallTargets.id, status: s.recallTargets.status, sentAt: s.recallTargets.sentAt, patientId: s.patients.id, patientName: sql<string>`${s.patients.lastName} || ', ' || ${s.patients.firstName}`, lastVisitAt: s.patients.lastVisitAt })
        .from(s.recallTargets)
        .innerJoin(s.patients, eq(s.patients.id, s.recallTargets.patientId))
        .where(eq(s.recallTargets.campaignId, id))
        .orderBy(s.patients.lastName);
      const events = await tx.select().from(s.recallEvents).where(eq(s.recallEvents.campaignId, id)).orderBy(desc(s.recallEvents.createdAt)).limit(200);
      const [{ eligible }] = c.status === 'draft' ? await tx.select({ eligible: sql<number>`count(*)::int` }).from(sql`(${this.eligibleSql(c)}) e`) : [{ eligible: targets.length }];
      return { ...c, targets, events, eligible };
    });
  }

  create(u: AuthUser, dto: CampaignInput) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [t] = await tx.select({ id: s.appointmentTypes.id }).from(s.appointmentTypes).where(eq(s.appointmentTypes.id, dto.appointmentTypeId));
      if (!t) throw notFound('appointment_type');
      const [c] = await tx.insert(s.recallCampaigns).values({ ...dto, practiceId: u.pid, createdBy: u.sub }).returning();
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'recall.created', entityType: 'recall_campaign', entityId: c.id });
      return c;
    });
  }

  /** Freezes the target list and queues the sending job. */
  async start(u: AuthUser, id: string) {
    const n = await this.dbs.tenant(u.pid, async (tx) => {
      const [c] = await tx.select().from(s.recallCampaigns).where(eq(s.recallCampaigns.id, id));
      if (!c) throw notFound('campaign');
      if (c.status !== 'draft') throw unprocessable('already_sent', 'Die Kampagne wurde bereits versendet.');
      const ids = (await tx.execute<{ id: string }>(this.eligibleSql(c))).rows.map((r) => r.id);
      if (ids.length) await tx.insert(s.recallTargets).values(ids.map((patientId) => ({ practiceId: u.pid, campaignId: id, patientId })));
      await tx.update(s.recallCampaigns).set({ status: 'sending' }).where(eq(s.recallCampaigns.id, id));
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'recall.started', entityType: 'recall_campaign', entityId: id, metadata: { targets: ids.length } });
      return ids.length;
    });
    await this.jobs.send('recall.send', { practiceId: u.pid, campaignId: id });
    return { targets: n };
  }

  /** Job: send one message per pending target. Consent is re-checked per target right now. */
  async sendCampaign(practiceId: string, campaignId: string) {
    const nids: string[] = [];
    await this.dbs.tenant(practiceId, async (tx) => {
      const [c] = await tx.select().from(s.recallCampaigns).where(eq(s.recallCampaigns.id, campaignId));
      const [p] = await tx.select({ slug: s.practices.slug }).from(s.practices).where(eq(s.practices.id, practiceId));
      if (!c) return;
      const targets = await tx.select().from(s.recallTargets).where(and(eq(s.recallTargets.campaignId, campaignId), eq(s.recallTargets.status, 'pending')));
      for (const t of targets) {
        const [consent] = await tx
          .select({ id: s.consents.id })
          .from(s.consents)
          .where(and(eq(s.consents.patientId, t.patientId), eq(s.consents.purpose, 'recall'), eq(s.consents.channel, c.channel), isNull(s.consents.withdrawnAt)));
        if (!consent) {
          await tx.update(s.recallTargets).set({ status: 'skipped' }).where(eq(s.recallTargets.id, t.id));
          await tx.insert(s.recallEvents).values({ practiceId, campaignId, targetId: t.id, kind: 'skipped_no_consent' });
          continue;
        }
        const token = newToken();
        const n = await this.notifications.queue(tx, { practiceId, patientId: t.patientId, kind: 'recall_invite', channel: c.channel, link: `${env().appOrigin}/p/${p.slug}/recall/${token}` });
        await tx.update(s.recallTargets).set({ status: n ? 'sent' : 'skipped', tokenHash: hashToken(token), sentAt: new Date() }).where(eq(s.recallTargets.id, t.id));
        await tx.insert(s.recallEvents).values({ practiceId, campaignId, targetId: t.id, kind: n ? 'sent' : 'skipped_no_consent' });
        if (n) nids.push(n.id);
      }
      await tx.update(s.recallCampaigns).set({ status: 'sent', sentAt: new Date() }).where(eq(s.recallCampaigns.id, campaignId));
    });
    await this.notifications.dispatch(practiceId, nids);
  }

  async findTarget(tx: Tx, token: string) {
    const [t] = await tx.select().from(s.recallTargets).where(and(eq(s.recallTargets.tokenHash, hashToken(token)), inArray(s.recallTargets.status, ['sent', 'booked', 'opted_out'])));
    if (!t) return null;
    const [c] = await tx.select().from(s.recallCampaigns).where(eq(s.recallCampaigns.id, t.campaignId));
    return { target: t, campaign: c };
  }
}
