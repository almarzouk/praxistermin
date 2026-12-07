import { Injectable } from '@nestjs/common';
import { EventEmitter } from 'node:events';

export interface QueueEvent {
  practiceId: string;
  locationId: string;
  type: 'queue.changed';
}

/** In-process bus for Server-Sent Events. One API container, so no broker is needed. */
@Injectable()
export class EventBus {
  private readonly emitter = new EventEmitter().setMaxListeners(500);

  emit(e: QueueEvent) {
    this.emitter.emit('queue', e);
  }

  on(handler: (e: QueueEvent) => void): () => void {
    this.emitter.on('queue', handler);
    return () => this.emitter.off('queue', handler);
  }
}
