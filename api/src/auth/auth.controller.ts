import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { CookieOptions, Request, Response } from 'express';
import { ACCESS_COOKIE, REFRESH_COOKIE } from '../common/auth/auth.types.js';
import type { AuthUser } from '../common/auth/auth.types.js';
import { CurrentUser, DemoWriteAllowed, Public } from '../common/auth/decorators.js';
import { env } from '../config/env.js';
import { ACCESS_TTL_SECONDS, AuthService, IssuedTokens, REFRESH_TTL_DAYS } from './auth.service.js';
import { ChangePasswordDto, LoginDto, SwitchPracticeDto } from './auth.dto.js';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  private cookie(maxAgeMs: number, path = '/'): CookieOptions {
    return { httpOnly: true, secure: env().cookieSecure, sameSite: 'lax', path, maxAge: maxAgeMs };
  }

  private setCookies(res: Response, t: IssuedTokens) {
    res.cookie(ACCESS_COOKIE, t.access, this.cookie(ACCESS_TTL_SECONDS * 1000));
    res.cookie(REFRESH_COOKIE, t.refresh, this.cookie(REFRESH_TTL_DAYS * 86_400_000, '/api/v1/auth'));
  }

  @Public()
  @Throttle({ default: { limit: () => env().loginRateLimit, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  async login(@Body() dto: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const t = await this.auth.login(dto.email, dto.password, req.ip);
    this.setCookies(res, t);
    return { role: t.user.role, practiceId: t.user.pid, demo: t.user.demo };
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const t = await this.auth.refresh(req.cookies?.[REFRESH_COOKIE]);
    this.setCookies(res, t);
    return { ok: true };
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(req.cookies?.[REFRESH_COOKIE]);
    res.clearCookie(ACCESS_COOKIE, { path: '/' });
    res.clearCookie(REFRESH_COOKIE, { path: '/api/v1/auth' });
  }

  @DemoWriteAllowed()
  @Post('switch-practice')
  @HttpCode(200)
  async switch(@CurrentUser() u: AuthUser, @Body() dto: SwitchPracticeDto, @Res({ passthrough: true }) res: Response) {
    const t = await this.auth.switchPractice(u, dto.practiceId);
    this.setCookies(res, t);
    return { practiceId: t.user.pid, role: t.user.role };
  }

  @Post('password')
  @HttpCode(204)
  async changePassword(@CurrentUser() u: AuthUser, @Body() dto: ChangePasswordDto) {
    await this.auth.changePassword(u, dto.currentPassword, dto.newPassword);
  }
}

@ApiTags('auth')
@Controller('me')
export class MeController {
  constructor(private readonly auth: AuthService) {}

  @Get()
  me(@CurrentUser() u: AuthUser) {
    return this.auth.me(u);
  }
}
