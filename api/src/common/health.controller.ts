import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { sql } from 'drizzle-orm';
import { SkipThrottle } from '@nestjs/throttler';
import { env } from '../config/env.js';
import { DbService } from '../database/db.service.js';
import { Public } from './auth/decorators.js';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly dbs: DbService) {}

  @Public()
  @SkipThrottle()
  @Get()
  async health() {
    await this.dbs.db.execute(sql`select 1`);
    return { status: 'ok', demo: env().demoMode };
  }
}
