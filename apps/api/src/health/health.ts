import { Controller, Get, Inject, Module } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { Public } from '../auth/auth.js';
import { ENV, type Env } from '../config/env.js';
import { DB, type Db } from '../db/db.module.js';

@Controller('health')
export class HealthController {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Liveness plus which drivers are real and which are simulated. */
  @Public()
  @Get()
  async health() {
    await this.db.execute(sql`select 1`);
    return {
      ok: true,
      drivers: {
        storage: this.env.STORAGE_DRIVER,
        vision: this.env.VISION_DRIVER,
        messaging: this.env.MESSAGING_DRIVER,
        agent: this.env.AGENT_DRIVER,
        speech: this.env.SPEECH_DRIVER,
      },
      demo: this.env.DEMO_ENABLED,
    };
  }
}

@Module({ controllers: [HealthController] })
export class HealthModule {}
