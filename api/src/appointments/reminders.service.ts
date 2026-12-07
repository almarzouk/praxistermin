import { Injectable, OnModuleInit } from '@nestjs/common';
import { and, eq, gte, inArray, isNull, lte } from 'drizzle-orm';
import { DbService } from '../database/db.service.js';
import * as s from '../database/schema.js';
import { JobsService } from '../jobs/jobs.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { BookingService } from './booking.service.js';

/**
 * Every 10 minutes: for each active reminder rule, queue a reminder for confirmed appointments that
 * start within the rule's window and have not been reminded yet. Whether the patient consented is
 * decided when the message is delivered (NotificationsService.deliver), not here.
 */
@Injectable()
export class RemindersService implements OnModuleInit {
  constructor(
    private readonly dbs: DbService,
    private readonly jobs: JobsService,
    private readonly booking: BookingService,
    private readonly notifications: NotificationsService,
  ) {}

  onModuleInit() {
    this.jobs.register('reminders.scan', () => this.scan(), '*/10 * * * *');
  }

  async scan(now = new Date()) {
    const practices = await this.dbs.db.select().from(s.practices);
    let queued = 0;
    for (const p of practices) {
      const ids = await this.dbs.tenant(p.id, async (tx) => {
        const rules = await tx.select().from(s.reminderRules).where(eq(s.reminderRules.isActive, true));
        const out: string[] = [];
        for (const rule of rules) {
          const due = await tx
            .select()
            .from(s.appointments)
            .where(and(
              eq(s.appointments.status, 'confirmed'),
              isNull(s.appointments.reminderSentAt),
              gte(s.appointments.startsAt, now),
              lte(s.appointments.startsAt, new Date(now.getTime() + rule.hoursBefore * 3600_000)),
            ));
          for (const a of due) {
            if (!a.patientId) continue;
            const token = await this.booking.createToken(tx, a, 'manage');
            const n = await this.notifications.queue(tx, { practiceId: p.id, patientId: a.patientId, appointmentId: a.id, kind: 'reminder', channel: rule.channel, link: BookingService.manageLink(p.slug, token), when: a.startsAt });
            if (n) out.push(n.id);
          }
          if (due.length) await tx.update(s.appointments).set({ reminderSentAt: now }).where(inArray(s.appointments.id, due.map((d) => d.id)));
        }
        return out;
      });
      queued += ids.length;
      await this.notifications.dispatch(p.id, ids);
    }
    return { queued };
  }
}
