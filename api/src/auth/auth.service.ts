import { HttpStatus, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { and, eq, isNull } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { AuditService } from '../common/audit.service.js';
import type { AuthUser, Role } from '../common/auth/auth.types.js';
import { hashToken, newToken } from '../common/crypto.js';
import { Problem } from '../common/http/problem.js';
import { DbService } from '../database/db.service.js';
import { memberships, practices, refreshTokens, users } from '../database/schema.js';
import { dummyHash, hashPassword, verifyPassword } from './password.js';

export const ACCESS_TTL_SECONDS = 15 * 60;
export const REFRESH_TTL_DAYS = 14;

export interface IssuedTokens {
  access: string;
  refresh: string;
  user: AuthUser;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly dbs: DbService,
    private readonly jwt: JwtService,
    private readonly audit: AuditService,
  ) {}

  private invalid() {
    return new Problem(HttpStatus.UNAUTHORIZED, 'invalid_credentials', 'E-Mail oder Passwort ist falsch.');
  }

  async login(email: string, password: string, ip?: string): Promise<IssuedTokens> {
    const db = this.dbs.db;
    const [user] = await db.select().from(users).where(eq(users.email, email.trim())).limit(1);
    const ok = await verifyPassword(user?.passwordHash ?? (await dummyHash()), password);
    if (!user || !ok || !user.isActive) throw this.invalid();
    const [m] = await db.select().from(memberships).where(eq(memberships.userId, user.id)).orderBy(memberships.createdAt).limit(1);
    if (!m) throw this.invalid();
    await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
    await this.dbs.tenant(m.practiceId, (tx) =>
      this.audit.log(tx, { practiceId: m.practiceId, userId: user.id, action: 'auth.login', entityType: 'user', entityId: user.id, metadata: { ip } }),
    );
    return this.issue({ sub: user.id, pid: m.practiceId, role: m.role as Role, demo: user.isDemo, prid: m.practitionerId }, randomUUID());
  }

  private async issue(user: AuthUser, familyId: string): Promise<IssuedTokens> {
    const access = await this.jwt.signAsync({ ...user }, { expiresIn: ACCESS_TTL_SECONDS });
    const refresh = newToken();
    await this.dbs.db.insert(refreshTokens).values({
      userId: user.sub,
      practiceId: user.pid,
      familyId,
      tokenHash: hashToken(refresh),
      expiresAt: new Date(Date.now() + REFRESH_TTL_DAYS * 86_400_000),
    });
    return { access, refresh, user };
  }

  /** Refresh token rotation with reuse detection: a reused token revokes the whole family. */
  async refresh(token: string | undefined): Promise<IssuedTokens> {
    if (!token) throw new Problem(HttpStatus.UNAUTHORIZED, 'unauthorized', 'Bitte anmelden.');
    const db = this.dbs.db;
    const [row] = await db.select().from(refreshTokens).where(eq(refreshTokens.tokenHash, hashToken(token))).limit(1);
    if (!row) throw new Problem(HttpStatus.UNAUTHORIZED, 'unauthorized', 'Bitte anmelden.');
    if (row.revokedAt || row.expiresAt < new Date()) {
      await db.update(refreshTokens).set({ revokedAt: new Date() }).where(and(eq(refreshTokens.familyId, row.familyId), isNull(refreshTokens.revokedAt)));
      throw new Problem(HttpStatus.UNAUTHORIZED, 'session_revoked', 'Sitzung beendet. Bitte erneut anmelden.');
    }
    await db.update(refreshTokens).set({ revokedAt: new Date() }).where(eq(refreshTokens.id, row.id));
    const [user] = await db.select().from(users).where(eq(users.id, row.userId)).limit(1);
    const [m] = await db
      .select()
      .from(memberships)
      .where(and(eq(memberships.userId, row.userId), eq(memberships.practiceId, row.practiceId)))
      .limit(1);
    if (!user?.isActive || !m) throw new Problem(HttpStatus.UNAUTHORIZED, 'unauthorized', 'Bitte anmelden.');
    return this.issue({ sub: user.id, pid: m.practiceId, role: m.role as Role, demo: user.isDemo, prid: m.practitionerId }, row.familyId);
  }

  async logout(token: string | undefined) {
    if (!token) return;
    const db = this.dbs.db;
    const [row] = await db.select().from(refreshTokens).where(eq(refreshTokens.tokenHash, hashToken(token))).limit(1);
    if (row) await db.update(refreshTokens).set({ revokedAt: new Date() }).where(eq(refreshTokens.familyId, row.familyId));
  }

  async switchPractice(current: AuthUser, practiceId: string): Promise<IssuedTokens> {
    const db = this.dbs.db;
    const [m] = await db
      .select()
      .from(memberships)
      .where(and(eq(memberships.userId, current.sub), eq(memberships.practiceId, practiceId)))
      .limit(1);
    if (!m) throw new Problem(HttpStatus.FORBIDDEN, 'forbidden', 'Kein Zugriff auf diese Praxis.');
    return this.issue({ sub: current.sub, pid: m.practiceId, role: m.role as Role, demo: current.demo, prid: m.practitionerId }, randomUUID());
  }

  async me(u: AuthUser) {
    const db = this.dbs.db;
    const [user] = await db.select().from(users).where(eq(users.id, u.sub)).limit(1);
    if (!user) throw new Problem(HttpStatus.UNAUTHORIZED, 'unauthorized', 'Bitte anmelden.');
    const ms = await db
      .select({ practiceId: memberships.practiceId, role: memberships.role, name: practices.name, slug: practices.slug })
      .from(memberships)
      .innerJoin(practices, eq(practices.id, memberships.practiceId))
      .where(eq(memberships.userId, u.sub));
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      locale: user.locale,
      isDemo: user.isDemo,
      role: u.role,
      practiceId: u.pid,
      practitionerId: u.prid ?? null,
      practice: ms.find((m) => m.practiceId === u.pid) ?? null,
      memberships: ms,
    };
  }

  async changePassword(u: AuthUser, current: string, next: string) {
    const db = this.dbs.db;
    const [user] = await db.select().from(users).where(eq(users.id, u.sub)).limit(1);
    if (!user || !(await verifyPassword(user.passwordHash, current))) throw this.invalid();
    await db.update(users).set({ passwordHash: await hashPassword(next) }).where(eq(users.id, u.sub));
    await db.update(refreshTokens).set({ revokedAt: new Date() }).where(and(eq(refreshTokens.userId, u.sub), isNull(refreshTokens.revokedAt)));
    await this.dbs.tenant(u.pid, (tx) => this.audit.log(tx, { practiceId: u.pid, userId: u.sub, action: 'auth.password_changed', entityType: 'user', entityId: u.sub }));
  }
}
