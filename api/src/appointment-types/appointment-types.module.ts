import { Module } from '@nestjs/common';
import { AppointmentTypesController } from './appointment-types.controller.js';
import { AppointmentTypesService } from './appointment-types.service.js';

@Module({ controllers: [AppointmentTypesController], providers: [AppointmentTypesService], exports: [AppointmentTypesService] })
export class AppointmentTypesModule {}
