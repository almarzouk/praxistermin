import { Injectable, OnModuleInit } from '@nestjs/common';
import { and, asc, desc, eq, gte, lte, notInArray, or, isNull, sql, lt } from 'drizzle-orm';
import { AuditService } from '../common/audit.service.js';
import type { AuthUser } from '../common/auth/auth.types.js';
import { hashToken, newToken } from '../common/crypto.js';
import { notFound } from '../common/http/problem.js';
import { env } from '../config/env.js';
import { DbService } from '../database/db.service.js';
import * as s from '../database/schema.js';
import { JobsService } from '../jobs/jobs.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { berlinDate } from '../scheduling/slot-engine.js';
import { SchedulingService } from '../scheduling/scheduling.service.js';
import { computeSlots } from '../scheduling/slot-engine.js';

export const OFFER_HOURS = 2;

@Injectable()
export class WaitlistService implements OnModuleInit {
  constructor(
    private readonly dbs: DbService,
    private readonly jobs: JobsService,
    private readonly scheduling: SchedulingService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  onModuleInit() {
    this.jobs.register('waitlist.offer', (d: { practiceId: string; appointmentId: string; exclude?: string[] }) => this.offer(d.practiceId, d.appointmentId, d.exclude ?? []));
    this.jobs.register('waitlist.expire', () => this.expireOffers(), '*/10 * * * *');
  }

  /**
   * A cancelled appointment frees a slot: offer it to the first person on the waitlist whose
   * wish (type, optional doctor, date range) matches, if the slot is still free.
   */
  async offer(practiceId: string, appointmentId: string, exclude: string[]) {
    const nid = await this.dbs.tenant(practiceId, async (tx) => {
      const [a] = await tx.select().from(s.appointments).where(eq(s.appointments.id, appointmentId));
      if (!a || a.startsAt < new Date()) return null;
      const date = berlinDate(a.startsAt);
      const q = await this.scheduling.buildQuery(tx, { practiceId, appointmentTypeId: a.appointmentTypeId, practitionerId: a.practitionerId, from: date, to: date, online: false });
      const stillFree = computeSlots(q).some((x) => new Date(x.start).getTime() === a.startsAt.getTime());
      if (!stillFree) return null;
      const [entry] = await tx
        .select()
        .from(s.waitlistEntries)
        .where(and(
          eq(s.waitlistEntries.status, 'waiting'),
          eq(s.waitlistEntries.appointmentTypeId, a.appointmentTypeId),
          or(isNull(s.waitlistEntries.practitionerId), eq(s.waitlistEntries.practitionerId, a.practitionerId)),
          lte(s.waitlistEntries.earliestDate, date),
          gte(s.waitlistEntries.latestDate, date),
          exclude.length ? notInArray(s.waitlistEntries.id, exclude) : undefined,
        ))
        .orderBy(asc(s.waitlistEntries.createdAt))
        .limit(1);
      if (!entry) return null;
      const token = newToken();
      await tx.update(s.waitlistEntries).set({
        status: 'offered', offerTokenHash: hashToken(token), offerStartsAt: a.startsAt, offerPractitionerId: a.practitionerId,
        offerExpiresAt: new Date(Date.now() + OFFER_HOURS * 3600_000),
      }).where(eq(s.waitlistEntries.id, entry.id));
      const [p] = await tx.select({ slug: s.practices.slug }).from(s.practices).where(eq(s.practices.id, practiceId));
      const n = await this.notifications.queue(tx, { practiceId, patientId: entry.patientId, kind: 'waitlist_offer', channel: 'email', link: `${env().appOrigin}/p/${p.slug}/angebot/${token}`, when: a.startsAt });
      await this.audit.log(tx, { practiceId, action: 'waitlist.offered', entityType: 'waitlist_entry', entityId: entry.id, metadata: { appointmentId } });
      return n?.id ?? null;
    });
    await this.notifications.dispatch(practiceId, [nid]);
  }

  /** Offers not taken in time go back to waiting, and the slot is offered to the next person. */
  async expireOffers() {
    const expired = await this.dbs.system((tx) =>
      tx.update(s.waitlistEntries).set({ status: 'waiting', offerTokenHash: null }).where(and(eq(s.waitlistEntries.status, 'offered'), lt(s.waitlistEntries.offerExpiresAt, new Date()))).returning(),
    );
    for (const e of expired) {
      const [a] = await this.dbs.tenant(e.practiceId, (tx) =>
        tx.select({ id: s.appointments.id }).from(s.appointments).where(and(eq(s.appointments.status, 'cancelled'), eq(s.appointments.startsAt, e.offerStartsAt!), eq(s.appointments.practitionerId, e.offerPractitionerId!))).limit(1),
      );
      if (a) await this.offer(e.practiceId, a.id, [e.id]);
    }
    return { expired: expired.length };
  }

  list(u: AuthUser) {
    return this.dbs.tenant(u.pid, (tx) =>
      tx
        .select({
          id: s.waitlistEntries.id, status: s.waitlistEntries.status, earliestDate: s.waitlistEntries.earliestDate, latestDate: s.waitlistEntries.latestDate,
          createdAt: s.waitlistEntries.createdAt, offerStartsAt: s.waitlistEntries.offerStartsAt, offerExpiresAt: s.waitlistEntries.offerExpiresAt,
          patientId: s.patients.id, patientName: sql<string>`${s.patients.lastName} || ', ' || ${s.patients.firstName}`,
          typeName: s.appointmentTypes.name, practitionerId: s.waitlistEntries.practitionerId,
        })
        .from(s.waitlistEntries)
        .innerJoin(s.patients, eq(s.patients.id, s.waitlistEntries.patientId))
        .innerJoin(s.appointmentTypes, eq(s.appointmentTypes.id, s.waitlistEntries.appointmentTypeId))
        .orderBy(desc(sql`${s.waitlistEntries.status} in ('waiting','offered')`), asc(s.waitlistEntries.createdAt)),
    );
  }

  async add(u: AuthUser, dto: { patientId: string; appointmentTypeId: string; practitionerId?: string; earliestDate: string; latestDate: string }) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [p] = await tx.select({ id: s.patients.id }).from(s.patients).where(eq(s.patients.id, dto.patientId));
      if (!p) throw notFound('patient');
      const [e] = await tx.insert(s.waitlistEntries).values({ ...dto, practitionerId: dto.practitionerId ?? null, practiceId: u.pid }).returning();
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'waitlist.added', entityType: 'waitlist_entry', entityId: e.id });
      return e;
    });
  }

  async remove(u: AuthUser, id: string) {
    return this.dbs.tenant(u.pid, async (tx) => {
      const [e] = await tx.update(s.waitlistEntries).set({ status: 'cancelled' }).where(eq(s.waitlistEntries.id, id)).returning();
      if (!e) throw notFound('waitlist_entry');
      await this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'waitlist.removed', entityType: 'waitlist_entry', entityId: id });
    });
  }
}
