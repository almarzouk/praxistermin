import { Injectable, OnModuleInit } from '@nestjs/common';
import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';
import { DateTime } from 'luxon';
import { AuditService } from '../common/audit.service.js';
import type { AuthUser } from '../common/auth/auth.types.js';
import { notFound } from '../common/http/problem.js';
import { offset, Page, PageQuery } from '../common/http/pagination.js';
import { DbService, Tx } from '../database/db.service.js';
import * as s from '../database/schema.js';
import { JobsService } from '../jobs/jobs.service.js';
import { PRACTICE_TZ } from '../scheduling/slot-engine.js';
import { DEFAULT_TEMPLATES, render } from './templates.js';
import { MessageTransport } from './transport.js';

/** Kinds that are optional communication and therefore need a valid, channel-specific consent at send time. */
const CONSENT_FOR: Record<string, 'reminder' | 'recall' | undefined> = { reminder: 'reminder', recall_invite: 'recall' };

export interface QueueInput {
  practiceId: string;
  patientId: string;
  appointmentId?: string | null;
  kind: string;
  channel: 'email' | 'sms';
  link: string;
  when?: Date; // appointment time for {{date}} / {{time}}
}

export function formatBerlin(d: Date) {
  const dt = DateTime.fromJSDate(d, { zone: PRACTICE_TZ }).setLocale('de-DE');
  return { date: dt.toFormat('cccc, d. LLLL yyyy'), time: dt.toFormat('HH:mm') };
}

@Injectable()
export class NotificationsService implements OnModuleInit {
  constructor(
    private readonly dbs: DbService,
    private readonly jobs: JobsService,
    private readonly transport: MessageTransport,
    private readonly audit: AuditService,
  ) {}

  onModuleInit() {
    this.jobs.register('notification.send', (d: { practiceId: string; id: string }) => this.deliver(d.practiceId, d.id));
  }

  /** Renders and stores a message inside the caller's transaction. Returns null if the patient has no contact for the channel. */
  async queue(tx: Tx, q: QueueInput): Promise<{ id: string; subject: string; body: string; recipient: string } | null> {
    const kind = q.channel === 'email' ? 'email' : 'mobile';
    const [contact] = await tx
      .select()
      .from(s.patientContacts)
      .where(and(eq(s.patientContacts.patientId, q.patientId), eq(s.patientContacts.kind, kind)))
      .orderBy(desc(s.patientContacts.isPrimary))
      .limit(1);
    if (!contact) return null;
    const [patient] = await tx.select().from(s.patients).where(eq(s.patients.id, q.patientId));
    const [practice] = await tx.select().from(s.practices).where(eq(s.practices.id, q.practiceId));
    const [tpl] = await tx
      .select()
      .from(s.notificationTemplates)
      .where(and(eq(s.notificationTemplates.kind, q.kind), eq(s.notificationTemplates.channel, q.channel), eq(s.notificationTemplates.language, 'de')));
    const def = DEFAULT_TEMPLATES[q.kind];
    const subjectTpl = tpl?.subject ?? def.subject;
    const bodyTpl = tpl?.body ?? (q.channel === 'sms' ? def.sms : def.body);
    const when = q.when ? formatBerlin(q.when) : { date: '', time: '' };
    const vars = {
      patientName: `${patient.firstName} ${patient.lastName}`,
      practiceName: practice.name,
      address: `${practice.street}, ${practice.zip} ${practice.city}`,
      phone: practice.phone,
      link: q.link,
      ...when,
    };
    const [row] = await tx
      .insert(s.notifications)
      .values({
        practiceId: q.practiceId,
        patientId: q.patientId,
        appointmentId: q.appointmentId ?? null,
        kind: q.kind,
        channel: q.channel,
        recipient: contact.value,
        subject: render(subjectTpl, vars),
        body: render(bodyTpl, vars),
      })
      .returning();
    return { id: row.id, subject: row.subject, body: row.body, recipient: row.recipient };
  }

  /** Call after the transaction that queued the messages has committed. */
  async dispatch(practiceId: string, ids: (string | undefined | null)[]) {
    for (const id of ids) if (id) await this.jobs.send('notification.send', { practiceId, id });
  }

  /** Delivery job. The consent check happens here, at send time, not when the message was scheduled. */
  async deliver(practiceId: string, id: string) {
    await this.dbs.tenant(practiceId, async (tx) => {
      const [n] = await tx.select().from(s.notifications).where(eq(s.notifications.id, id));
      if (!n || n.status !== 'queued') return;
      const purpose = CONSENT_FOR[n.kind];
      if (purpose && n.patientId) {
        const [c] = await tx
          .select({ id: s.consents.id })
          .from(s.consents)
          .where(and(eq(s.consents.patientId, n.patientId), eq(s.consents.purpose, purpose), eq(s.consents.channel, n.channel), isNull(s.consents.withdrawnAt)))
          .limit(1);
        if (!c) {
          await tx.update(s.notifications).set({ status: 'skipped', skipReason: 'no_consent' }).where(eq(s.notifications.id, id));
          return;
        }
      }
      try {
        const result = await this.transport.deliver({ channel: n.channel, to: n.recipient, subject: n.subject, body: n.body });
        await tx.update(s.notifications).set({ status: 'sent', sentAt: new Date(), skipReason: result === 'simulated' ? 'simulated' : null }).where(eq(s.notifications.id, id));
      } catch (e) {
        await tx.update(s.notifications).set({ status: 'failed', skipReason: String((e as Error).message).slice(0, 200) }).where(eq(s.notifications.id, id));
      }
    });
  }

  // ----- staff endpoints -----
  async list(u: AuthUser, q: PageQuery & { status?: string; kind?: string }): Promise<Page<unknown>> {
    return this.dbs.tenant(u.pid, async (tx) => {
      const where = and(
        q.status ? eq(s.notifications.status, q.status as 'queued') : undefined,
        q.kind ? eq(s.notifications.kind, q.kind) : undefined,
        q.q ? sql`(${s.notifications.recipient} ilike ${'%' + q.q + '%'} or ${s.notifications.subject} ilike ${'%' + q.q + '%'})` : undefined,
      );
      const items = await tx.select().from(s.notifications).where(where).orderBy(desc(s.notifications.createdAt)).limit(q.pageSize).offset(offset(q));
      const [{ total }] = await tx.select({ total: sql<number>`count(*)::int` }).from(s.notifications).where(where);
      return { items, total, page: q.page, pageSize: q.pageSize };
    });
  }

  get(u: AuthUser, id: string) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [n] = await tx.select().from(s.notifications).where(eq(s.notifications.id, id));
      if (!n) throw notFound('notification');
      return n;
    });
  }

  templates(u: AuthUser) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const rows = await tx.select().from(s.notificationTemplates).orderBy(asc(s.notificationTemplates.kind), asc(s.notificationTemplates.channel));
      return { templates: rows, defaults: DEFAULT_TEMPLATES };
    });
  }

  updateTemplate(u: AuthUser, id: string, dto: { subject: string; body: string }) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [t] = await tx.update(s.notificationTemplates).set({ ...dto, updatedAt: new Date() }).where(eq(s.notificationTemplates.id, id)).returning();
      if (!t) throw notFound('template');
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'template.updated', entityType: 'notification_template', entityId: id });
      return t;
    });
  }

  reminderRules(u: AuthUser) {
    return this.dbs.tenant(u.pid, (tx) => tx.select().from(s.reminderRules).orderBy(desc(s.reminderRules.hoursBefore)));
  }
  createReminderRule(u: AuthUser, dto: { channel: 'email' | 'sms'; hoursBefore: number }) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [r] = await tx.insert(s.reminderRules).values({ ...dto, practiceId: u.pid }).returning();
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'reminder_rule.created', entityType: 'reminder_rule', entityId: r.id });
      return r;
    });
  }
  updateReminderRule(u: AuthUser, id: string, dto: { isActive?: boolean; hoursBefore?: number }) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [r] = await tx.update(s.reminderRules).set(dto).where(eq(s.reminderRules.id, id)).returning();
      if (!r) throw notFound('reminder_rule');
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'reminder_rule.updated', entityType: 'reminder_rule', entityId: id });
      return r;
    });
  }
  deleteReminderRule(u: AuthUser, id: string) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [r] = await tx.delete(s.reminderRules).where(eq(s.reminderRules.id, id)).returning();
      if (!r) throw notFound('reminder_rule');
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'reminder_rule.deleted', entityType: 'reminder_rule', entityId: id });
    });
  }
}
