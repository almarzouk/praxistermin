import { Global, Module } from '@nestjs/common';
import { AuditService } from './audit.service.js';
import { EventBus } from './event-bus.js';

@Global()
@Module({ providers: [AuditService, EventBus], exports: [AuditService, EventBus] })
export class CommonModule {}
