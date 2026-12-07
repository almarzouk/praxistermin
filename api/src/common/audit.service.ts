import { Injectable } from '@nestjs/common';
import { auditEvents } from '../database/schema.js';
import type { Tx } from '../database/db.service.js';

export interface AuditInput {
  practiceId: string;
  userId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
}

/** Writes audit rows inside the caller's transaction, so the log and the change commit together. */
@Injectable()
export class AuditService {
  async log(tx: Tx, e: AuditInput) {
    await tx.insert(auditEvents).values({
      practiceId: e.practiceId,
      userId: e.userId ?? null,
      action: e.action,
      entityType: e.entityType,
      entityId: e.entityId ?? null,
      metadata: e.metadata ?? {},
    });
  }
}
