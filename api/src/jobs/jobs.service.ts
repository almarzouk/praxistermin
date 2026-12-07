import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { PgBoss } from 'pg-boss';
import { env } from '../config/env.js';

type Handler = (data: any) => Promise<unknown>;

/**
 * Background jobs on pg-boss: the queue lives in PostgreSQL, so the server needs no Redis.
 * With JOBS_ENABLED=false (integration tests) a sent job runs inline, which keeps tests deterministic.
 */
@Injectable()
export class JobsService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger('Jobs');
  private boss?: PgBoss;
  private readonly handlers = new Map<string, Handler>();
  private readonly schedules: { name: string; cron: string }[] = [];

  register(name: string, handler: Handler, cron?: string) {
    this.handlers.set(name, handler);
    if (cron) this.schedules.push({ name, cron });
  }

  async onApplicationBootstrap() {
    if (!env().jobsEnabled) return;
    this.boss = new PgBoss({ connectionString: env().databaseUrl, schema: 'pgboss' });
    this.boss.on('error', (e) => this.log.error(e));
    await this.boss.start();
    for (const [name, handler] of this.handlers) {
      await this.boss.createQueue(name);
      await this.boss.work(name, async (jobs) => {
        for (const job of jobs) await handler(job.data);
      });
    }
    for (const s of this.schedules) await this.boss.schedule(s.name, s.cron, {}, { tz: 'Europe/Berlin' });
    this.log.log(`pg-boss started with ${this.handlers.size} queues`);
  }

  async send(name: string, data: object = {}, startAfterSeconds?: number) {
    if (!this.boss) {
      const h = this.handlers.get(name);
      if (h && !startAfterSeconds) await h(data);
      return;
    }
    if (startAfterSeconds) await this.boss.sendAfter(name, data, null, startAfterSeconds);
    else await this.boss.send(name, data);
  }

  /** Run a registered job now (admin "run now" buttons, tests). */
  async runNow(name: string, data: object = {}) {
    const h = this.handlers.get(name);
    if (!h) throw new Error(`unknown job ${name}`);
    return h(data);
  }

  async onModuleDestroy() {
    await this.boss?.stop({ graceful: true, timeout: 5000 });
  }
}
