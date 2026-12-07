import 'reflect-metadata';
import { SwaggerModule } from '@nestjs/swagger';
import { createApp, openApiDocument } from './bootstrap.js';
import { env } from './config/env.js';

async function bootstrap() {
  const app = await createApp();
  SwaggerModule.setup('api/docs', app, openApiDocument(app), { jsonDocumentUrl: 'api/docs/openapi.json' });
  await app.listen(env().port, '0.0.0.0');
}
await bootstrap();
