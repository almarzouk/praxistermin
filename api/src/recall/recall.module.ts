import { Module } from '@nestjs/common';
import { RecallController } from './recall.controller.js';
import { RecallService } from './recall.service.js';

@Module({ controllers: [RecallController], providers: [RecallService], exports: [RecallService] })
export class RecallModule {}
