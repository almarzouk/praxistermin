import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

/** Applies SQL migrations from ./drizzle. Used by `npm run db:migrate` and on container start. */
export async function runMigrations(databaseUrl: string) {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 1 });
  try {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const folder = process.env.MIGRATIONS_DIR ?? path.resolve(here, '../../drizzle');
    await migrate(drizzle(pool), { migrationsFolder: folder });
  } finally {
    await pool.end();
  }
}
