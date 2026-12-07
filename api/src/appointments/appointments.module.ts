import { Module } from '@nestjs/common';
import { SchedulingService } from '../scheduling/scheduling.service.js';
import { AppointmentsController } from './appointments.controller.js';
import { AppointmentsService } from './appointments.service.js';
import { BookingService } from './booking.service.js';
import { RemindersService } from './reminders.service.js';

@Module({
  controllers: [AppointmentsController],
  providers: [AppointmentsService, BookingService, SchedulingService, RemindersService],
  exports: [AppointmentsService, BookingService, SchedulingService, RemindersService],
})
export class AppointmentsModule {}
