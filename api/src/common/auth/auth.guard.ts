import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { Problem } from '../http/problem.js';
import { ACCESS_COOKIE, AuthUser, Role } from './auth.types.js';
import { DEMO_WRITE_ALLOWED, IS_PUBLIC, ROLES } from './decorators.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Global guard, in order: authentication (JWT in httpOnly cookie), role check,
 * and the read-only rule for demo accounts. Business ownership checks live in the services.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const req = ctx.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const token = req.cookies?.[ACCESS_COOKIE];
    if (!token) throw new Problem(HttpStatus.UNAUTHORIZED, 'unauthorized', 'Bitte anmelden.');
    try {
      req.user = await this.jwt.verifyAsync<AuthUser>(token);
    } catch {
      throw new Problem(HttpStatus.UNAUTHORIZED, 'token_expired', 'Sitzung abgelaufen.');
    }

    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES, targets);
    if (roles && !roles.includes(req.user.role)) {
      throw new Problem(HttpStatus.FORBIDDEN, 'forbidden', 'Für diese Aktion fehlt die Berechtigung.');
    }

    if (req.user.demo && !SAFE_METHODS.has(req.method) && !this.reflector.getAllAndOverride<boolean>(DEMO_WRITE_ALLOWED, targets)) {
      throw new Problem(
        HttpStatus.FORBIDDEN,
        'demo_read_only',
        'Dies ist ein Demo-Konto mit Lesezugriff. Änderungen werden nicht gespeichert.',
      );
    }
    return true;
  }
}
