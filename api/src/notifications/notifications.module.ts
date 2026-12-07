import { Global, Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsService } from './notifications.service.js';
import { MessageTransport } from './transport.js';

@Global()
@Module({ controllers: [NotificationsController], providers: [NotificationsService, MessageTransport], exports: [NotificationsService] })
export class NotificationsModule {}
