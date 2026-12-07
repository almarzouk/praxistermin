import { Module, OnModuleInit } from '@nestjs/common';
import { AppointmentsModule } from '../appointments/appointments.module.js';
import { JobsService } from '../jobs/jobs.service.js';
import { RecallModule } from '../recall/recall.module.js';
import { WaitingRoomModule } from '../waiting-room/waiting-room.module.js';
import { PublicController } from './public.controller.js';
import { PublicService } from './public.service.js';

@Module({ imports: [AppointmentsModule, RecallModule, WaitingRoomModule], controllers: [PublicController], providers: [PublicService] })
export class PublicModule implements OnModuleInit {
  constructor(
    private readonly jobs: JobsService,
    private readonly svc: PublicService,
  ) {}

  onModuleInit() {
    this.jobs.register('bookings.expire', () => this.svc.expirePending(), '*/5 * * * *');
  }
}
