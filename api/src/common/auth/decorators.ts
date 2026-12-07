import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { AuthUser, Role } from './auth.types.js';

export const IS_PUBLIC = 'isPublic';
export const ROLES = 'roles';
export const DEMO_WRITE_ALLOWED = 'demoWriteAllowed';

/** Route needs no login (public booking, waiting room display, login itself). */
export const Public = () => SetMetadata(IS_PUBLIC, true);
/** Restrict to roles. Without it any logged-in staff member may call the route. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);
/** Writes that a read-only demo account may still do (login, logout, switching practice). */
export const DemoWriteAllowed = () => SetMetadata(DEMO_WRITE_ALLOWED, true);

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  return ctx.switchToHttp().getRequest().user;
});
