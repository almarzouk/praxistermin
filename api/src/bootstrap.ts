import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { ProblemFilter } from './common/http/problem.filter.js';

/** Shared by main.ts and the integration tests, so tests run the exact production pipeline. */
export async function createApp(): Promise<INestApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: process.env.NODE_ENV === 'test' ? ['error'] : undefined });
  app.set('trust proxy', 'loopback, uniquelocal');
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cookieParser());
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.useGlobalFilters(new ProblemFilter());
  app.enableShutdownHooks();
  return app;
}

export function openApiDocument(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle('PraxisTermin API')
    .setDescription('Online-Terminbuchung, Wartezimmer, Erinnerungen und Recall für Arztpraxen')
    .setVersion('1.0')
    .addCookieAuth('pt_access')
    .build();
  return SwaggerModule.createDocument(app, config);
}
