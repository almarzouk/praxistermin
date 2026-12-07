import { Injectable, Logger, Module, OnModuleInit } from '@nestjs/common';
import { and, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import { AppointmentsModule } from '../appointments/appointments.module.js';
import { Appointment, BookingService } from '../appointments/booking.service.js';
import { EventBus } from '../common/event-bus.js';
import { env } from '../config/env.js';
import { DbService } from '../database/db.service.js';
import * as s from '../database/schema.js';
import { JobsService } from '../jobs/jobs.service.js';
import { berlinDate, dayBounds } from '../scheduling/slot-engine.js';
import { WaitingRoomModule } from '../waiting-room/waiting-room.module.js';
import { WaitingRoomService } from '../waiting-room/waiting-room.service.js';
import { seedDemo } from './seed.js';

/**
 * Demo mode only:
 * - every night (03:20 Berlin) the whole data set is rebuilt with dates moved to "today";
 * - every 5 minutes the waiting room of the current day is simulated (arrivals, treatment, no-shows),
 *   so a visitor always sees a living practice.
 */
@Injectable()
export class DemoService implements OnModuleInit {
  private readonly log = new Logger('Demo');

  constructor(
    private readonly dbs: DbService,
    private readonly jobs: JobsService,
    private readonly booking: BookingService,
    private readonly waitingRoom: WaitingRoomService,
    private readonly bus: EventBus,
  ) {}

  onModuleInit() {
    if (!env().demoMode) return;
    this.jobs.register('demo.reset', () => this.reset(), env().demoResetCron);
    this.jobs.register('demo.tick', () => this.tick(), '*/5 * * * *');
  }

  async reset() {
    const staffPassword = process.env.SEED_STAFF_PASSWORD;
    const ownerPassword = process.env.SEED_OWNER_PASSWORD;
    const demoPassword = process.env.DEMO_PASSWORD;
    if (!staffPassword || !ownerPassword || !demoPassword) {
      this.log.error('demo reset skipped: seed passwords missing');
      return;
    }
    const t = Date.now();
    await seedDemo(this.dbs, { staffPassword, ownerPassword, demoPassword });
    this.log.log(`demo data reset in ${Math.round((Date.now() - t) / 1000)} s`);
  }

  async tick(now = new Date()) {
    const day = dayBounds(berlinDate(now));
    const practices = await this.dbs.db.select({ id: s.practices.id }).from(s.practices);
    for (const p of practices) {
      const locations = await this.dbs.tenant(p.id, async (tx) => {
        const touched = new Set<string>();
        const todays = await tx.select().from(s.appointments).where(and(gte(s.appointments.startsAt, day.start), lt(s.appointments.startsAt, day.end), inArray(s.appointments.status, ['confirmed', 'arrived', 'in_room'])));
        const queue = await tx.select().from(s.queueEntries).where(eq(s.queueEntries.serviceDate, berlinDate(now)));
        const qBy = new Map(queue.map((q) => [q.appointmentId, q]));
        for (const a of todays as Appointment[]) {
          const start = a.startsAt.getTime();
          const q = qBy.get(a.id);
          const skip = parseInt(a.id.replace(/-/g, '').slice(-2), 16) % 12 === 0; // ~8 % do not show up
          if (a.status === 'confirmed' && !skip && start - now.getTime() < 15 * 60_000 && start - now.getTime() > -10 * 60_000) {
            await this.waitingRoom.checkIn(tx, a, start % 3 === 0 ? 'qr' : 'reception', null);
            touched.add(a.locationId);
          } else if (a.status === 'confirmed' && start < now.getTime() - 20 * 60_000) {
            await this.booking.transition(tx, a, 'no_show', null, 'Demo-Simulation');
          } else if (a.status === 'arrived' && q && start < now.getTime() - 3 * 60_000) {
            await tx.update(s.queueEntries).set({ status: 'in_room', calledAt: q.calledAt ?? now, startedAt: now, roomId: q.roomId ?? a.roomId }).where(eq(s.queueEntries.id, q.id));
            await this.booking.transition(tx, a, 'in_room', null);
            touched.add(a.locationId);
          } else if (a.status === 'in_room' && q && a.endsAt.getTime() < now.getTime()) {
            await tx.update(s.queueEntries).set({ status: 'done', finishedAt: now }).where(eq(s.queueEntries.id, q.id));
            await this.booking.transition(tx, a, 'done', null);
            touched.add(a.locationId);
          }
        }
        return touched;
      });
      for (const locationId of locations) this.bus.emit({ practiceId: p.id, locationId, type: 'queue.changed' });
    }
  }
}

@Module({ imports: [AppointmentsModule, WaitingRoomModule], providers: [DemoService] })
export class DemoModule {}
