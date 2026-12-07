import { Module } from '@nestjs/common';
import { AppointmentsModule } from '../appointments/appointments.module.js';
import { WaitingRoomController } from './waiting-room.controller.js';
import { WaitingRoomService } from './waiting-room.service.js';

@Module({ imports: [AppointmentsModule], controllers: [WaitingRoomController], providers: [WaitingRoomService], exports: [WaitingRoomService] })
export class WaitingRoomModule {}
