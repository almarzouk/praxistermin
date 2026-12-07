import { createHash, randomBytes } from 'node:crypto';

/** URL-safe random token (≈ 256 bit). Only its SHA-256 hash is stored. */
export const newToken = () => randomBytes(32).toString('base64url');
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
