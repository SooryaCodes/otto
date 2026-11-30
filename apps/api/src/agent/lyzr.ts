import { Inject, Injectable, Logger } from '@nestjs/common';
import { AiCallsService } from '../ai/ai-calls.service.js';
import { ENV, type Env } from '../config/env.js';

/**
 * Lyzr Agent Studio. Otto AI is configured there with our tools (GET /v1/tools/openapi.json,
 * x-api-key auth). We send it the situation; it calls our tools to create drafts.
 * See docs/engineering/OTTO-AI.md for the agent's instructions and set-up.
 */
@Injectable()
export class LyzrClient {
  private readonly log = new Logger('Lyzr');

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly calls: AiCallsService,
  ) {}

  async chat(workshopId: string, message: string, sessionId: string): Promise<string | null> {
    const started = Date.now();
    const model = `lyzr-agent:${this.env.LYZR_AGENT_ID}`;
    try {
      const res = await fetch(`${this.env.LYZR_BASE_URL}/v3/inference/chat/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': this.env.LYZR_API_KEY! },
        body: JSON.stringify({ user_id: `otto-${workshopId}`, agent_id: this.env.LYZR_AGENT_ID, session_id: sessionId, message }),
        signal: AbortSignal.timeout(120_000),
      });
      const json = (await res.json()) as { response?: string; detail?: unknown };
      if (!res.ok) throw new Error(`Lyzr ${res.status}: ${JSON.stringify(json.detail ?? json)}`);
      await this.calls.record({ workshopId, purpose: 'agent_run', provider: 'lyzr', model, input: { message }, output: json, latencyMs: Date.now() - started, ok: true });
      return json.response ?? null;
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.log.warn(`run failed: ${msg}`);
      await this.calls.record({ workshopId, purpose: 'agent_run', provider: 'lyzr', model, input: { message }, latencyMs: Date.now() - started, ok: false, error: msg });
      return null;
    }
  }
}
