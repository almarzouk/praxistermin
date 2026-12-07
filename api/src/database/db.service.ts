import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { drizzle, NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { env } from '../config/env.js';
import * as schema from './schema.js';

export type Db = NodePgDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/**
 * Every query against tenant data runs inside a transaction that sets `app.practice_id`.
 * Row level security (FORCE RLS on every tenant table) then hides other practices' rows,
 * so a forgotten WHERE clause cannot leak data across practices.
 */
@Injectable()
export class DbService implements OnModuleDestroy {
  readonly pool: pg.Pool;
  readonly db: Db;

  constructor() {
    this.pool = new pg.Pool({ connectionString: env().databaseUrl, max: 10 });
    this.db = drizzle(this.pool, { schema });
  }

  /** Run fn with RLS scoped to one practice. */
  async tenant<T>(practiceId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.practice_id', ${practiceId}, true)`);
      return fn(tx);
    });
  }

  /** Cross-practice access for background jobs, seeding and login. Never call from a request path with user input as scope. */
  async system<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.system', 'on', true)`);
      return fn(tx);
    });
  }

  async onModuleDestroy() {
    await this.pool.end();
  }
}
