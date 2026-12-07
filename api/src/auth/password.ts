import { hash, verify } from '@node-rs/argon2';

// Argon2id with OWASP-recommended parameters (19 MiB, 2 iterations).
const OPTS = { memoryCost: 19456, timeCost: 2, parallelism: 1 };

export const hashPassword = (plain: string) => hash(plain, OPTS);
export const verifyPassword = (hashed: string, plain: string) => verify(hashed, plain).catch(() => false);

let dummy: Promise<string> | undefined;
/** A real hash checked when the e-mail is unknown, so a failed login takes the same time either way. */
export const dummyHash = () => (dummy ??= hashPassword('not-a-real-password-' + Math.random()));
