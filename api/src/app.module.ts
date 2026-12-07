import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppointmentTypesModule } from './appointment-types/appointment-types.module.js';
import { AppointmentsModule } from './appointments/appointments.module.js';
import { AuthModule } from './auth/auth.module.js';
import { AuthGuard } from './common/auth/auth.guard.js';
import { OriginCheckMiddleware } from './common/auth/origin.middleware.js';
import { CommonModule } from './common/common.module.js';
import { HealthController } from './common/health.controller.js';
import { env } from './config/env.js';
import { DatabaseModule } from './database/database.module.js';
import { JobsModule } from './jobs/jobs.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { PatientsModule } from './patients/patients.module.js';
import { PracticeModule } from './practice/practice.module.js';
import { PrivacyModule } from './privacy/privacy.module.js';
import { PublicModule } from './public/public.module.js';
import { RecallModule } from './recall/recall.module.js';
import { ReportsModule } from './reports/reports.module.js';
import { DemoModule } from './seed/demo.module.js';
import { WaitingRoomModule } from './waiting-room/waiting-room.module.js';
import { WaitlistModule } from './waitlist/waitlist.module.js';

@Module({
  imports: [
    JwtModule.register({ global: true, secret: env().jwtSecret, signOptions: { algorithm: 'HS256', issuer: 'praxistermin' }, verifyOptions: { algorithms: ['HS256'], issuer: 'praxistermin' } }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: env().nodeEnv === 'test' ? 10_000 : 300 }]),
    DatabaseModule,
    CommonModule,
    JobsModule,
    NotificationsModule,
    AuthModule,
    PracticeModule,
    AppointmentTypesModule,
    AppointmentsModule,
    PatientsModule,
    WaitingRoomModule,
    WaitlistModule,
    RecallModule,
    PublicModule,
    ReportsModule,
    PrivacyModule,
    DemoModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(OriginCheckMiddleware).forRoutes('*path');
  }
}
