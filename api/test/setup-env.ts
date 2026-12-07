// Integration tests run against a real PostgreSQL database (TEST_DATABASE_URL), never the dev database.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? '';
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';
process.env.JOBS_ENABLED = 'false';
process.env.MAIL_TRANSPORT = 'outbox';
process.env.APP_ORIGIN = 'http://localhost:3320';
process.env.DEMO_MODE = 'false';
process.env.LOGIN_RATE_LIMIT = '1000';
if (!process.env.DATABASE_URL) throw new Error('TEST_DATABASE_URL is required for integration tests');
