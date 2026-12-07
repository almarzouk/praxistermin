import 'reflect-metadata';
import { env } from './config/env.js';
import { runMigrations } from './database/migrate.js';
import { DbService } from './database/db.service.js';
import { seedDemo } from './seed/seed.js';

/** `node dist/src/cli.js migrate|seed` – used locally, in CI and in the container entrypoint. */
async function main() {
  const cmd = process.argv[2];
  if (cmd === 'migrate') {
    await runMigrations(env().databaseUrl);
    console.log('migrations applied');
    return;
  }
  if (cmd === 'seed') {
    const staffPassword = process.env.SEED_STAFF_PASSWORD;
    const ownerPassword = process.env.SEED_OWNER_PASSWORD;
    const demoPassword = process.env.DEMO_PASSWORD;
    if (!staffPassword || !ownerPassword || !demoPassword) throw new Error('SEED_STAFF_PASSWORD, SEED_OWNER_PASSWORD and DEMO_PASSWORD are required');
    const dbs = new DbService();
    const t = Date.now();
    await seedDemo(dbs, { staffPassword, ownerPassword, demoPassword, small: process.argv.includes('--small') });
    await dbs.onModuleDestroy();
    console.log(`demo data seeded in ${Math.round((Date.now() - t) / 1000)} s`);
    return;
  }
  console.error('usage: cli.js migrate | seed [--small]');
  process.exit(2);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
