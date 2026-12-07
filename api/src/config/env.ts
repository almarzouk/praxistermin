/** Reads and validates environment variables once at startup. */
function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

export interface AppEnv {
  databaseUrl: string;
  port: number;
  jwtSecret: string;
  appOrigin: string;
  cookieSecure: boolean;
  demoMode: boolean;
  mailTransport: 'outbox' | 'smtp';
  smtpUrl?: string;
  mailFrom: string;
  demoResetCron: string;
  jobsEnabled: boolean;
  nodeEnv: string;
  loginRateLimit: number;
}

let cached: AppEnv | undefined;

export function env(): AppEnv {
  if (cached) return cached;
  const jwtSecret = required('JWT_SECRET');
  if (jwtSecret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters');
  cached = {
    databaseUrl: required('DATABASE_URL'),
    port: Number(process.env.PORT ?? 4320),
    jwtSecret,
    appOrigin: (process.env.APP_ORIGIN ?? 'http://localhost:3320').replace(/\/$/, ''),
    cookieSecure: process.env.COOKIE_SECURE === 'true',
    demoMode: process.env.DEMO_MODE === 'true',
    mailTransport: process.env.MAIL_TRANSPORT === 'smtp' ? 'smtp' : 'outbox',
    smtpUrl: process.env.SMTP_URL || undefined,
    mailFrom: process.env.MAIL_FROM ?? 'PraxisTermin <no-reply@praxistermin.example>',
    demoResetCron: process.env.DEMO_RESET_CRON ?? '20 3 * * *',
    jobsEnabled: process.env.JOBS_ENABLED !== 'false',
    nodeEnv: process.env.NODE_ENV ?? 'development',
    loginRateLimit: Number(process.env.LOGIN_RATE_LIMIT ?? 10),
  };
  return cached;
}

/** Only for tests. */
export function resetEnvCache() {
  cached = undefined;
}
