import { Inject, Injectable, Logger } from '@nestjs/common';
import { newId } from '../common/ids.js';
import { DB, type Db } from '../db/db.module.js';
import { aiCalls } from '../db/schema.js';

export interface AiCallRecord {
  workshopId?: string | null;
  purpose: string;
  provider: string;
  model: string;
  input: unknown;
  output?: unknown;
  latencyMs?: number;
  ok: boolean;
  error?: string;
}

/** Every model call is stored: the audit trail ("which model, how sure") and the first place to look when debugging. */
@Injectable()
export class AiCallsService {
  private readonly log = new Logger('AiCalls');

  constructor(@Inject(DB) private readonly db: Db) {}

  async record(call: AiCallRecord): Promise<string> {
    const id = newId('ai');
    const level = call.ok ? 'debug' : 'warn';
    this.log[level](`${call.purpose} ${call.provider}/${call.model} ok=${call.ok} ${call.latencyMs ?? '?'}ms ${call.error ?? ''}`.trim());
    await this.db.insert(aiCalls).values({
      id,
      workshopId: call.workshopId ?? null,
      purpose: call.purpose,
      provider: call.provider,
      model: call.model,
      input: call.input ?? {},
      output: call.output ?? null,
      latencyMs: call.latencyMs ?? null,
      ok: call.ok,
      error: call.error ?? null,
    });
    return id;
  }
}
