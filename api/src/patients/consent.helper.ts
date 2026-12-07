import { and, eq, isNull } from 'drizzle-orm';
import type { Tx } from '../database/db.service.js';
import * as s from '../database/schema.js';

/**
 * Grants or withdraws a channel-specific consent. Every grant references the exact consent text
 * version shown to the patient, so the practice can prove what was agreed and when.
 */
export async function setConsent(
  tx: Tx,
  practiceId: string,
  patientId: string,
  purpose: 'reminder' | 'recall',
  channel: 'email' | 'sms',
  granted: boolean,
  source: 'online' | 'reception' | 'link',
) {
  const active = await tx
    .select()
    .from(s.consents)
    .where(and(eq(s.consents.patientId, patientId), eq(s.consents.purpose, purpose), eq(s.consents.channel, channel), isNull(s.consents.withdrawnAt)));
  if (!granted) {
    if (active.length) {
      await tx.update(s.consents).set({ withdrawnAt: new Date() }).where(and(eq(s.consents.patientId, patientId), eq(s.consents.purpose, purpose), eq(s.consents.channel, channel), isNull(s.consents.withdrawnAt)));
      if (purpose === 'recall') {
        // Withdrawal stops pending recall messages immediately.
        await tx.update(s.recallTargets).set({ status: 'opted_out' }).where(and(eq(s.recallTargets.patientId, patientId), eq(s.recallTargets.status, 'pending')));
      }
    }
    return;
  }
  if (active.length) return;
  const [text] = await tx
    .select()
    .from(s.consentTexts)
    .where(and(eq(s.consentTexts.purpose, purpose), eq(s.consentTexts.channel, channel), eq(s.consentTexts.isCurrent, true)))
    .limit(1);
  if (!text) throw new Error(`no consent text for ${purpose}/${channel}`);
  await tx.insert(s.consents).values({ practiceId, patientId, consentTextId: text.id, purpose, channel, source });
}
