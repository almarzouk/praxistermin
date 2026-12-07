import 'reflect-metadata';
import { writeFileSync } from 'node:fs';
import { createApp, openApiDocument } from './bootstrap.js';

/** Writes openapi.json without starting the server; the frontend generates its request types from it. */
const app = await createApp();
writeFileSync(process.argv[2] ?? 'openapi.json', JSON.stringify(openApiDocument(app), null, 2));
await app.close();
