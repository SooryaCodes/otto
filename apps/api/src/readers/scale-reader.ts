import { Global, Inject, Injectable, Module } from '@nestjs/common';
import OpenAI from 'openai';
import { AiCallsService } from '../ai/ai-calls.service.js';
import { ENV, type Env } from '../config/env.js';

export interface ScaleReading {
  /** Raw text of the display as read, or null if the display could not be read. */
  text: string | null;
  /** How sure the reader is, 0 to 100, when it says. */
  confidence: number | null;
  provider: string;
  model: string;
  simulated: boolean;
  latencyMs: number;
}

export interface ReadContext {
  workshopId: string;
  /** Simulated driver only: echoes this (the phone's reading), so demos work without a key. */
  simulateAs?: string | null;
}

/** The second, independent reading of the scale display (the phone makes the first). */
export interface ScaleReader {
  read(photo: Buffer, mime: string, ctx: ReadContext): Promise<ScaleReading>;
}

export const SCALE_READER = Symbol('SCALE_READER');

const PROMPT = [
  'You read digital weighing scale displays in a jewellery workshop.',
  'Return exactly the number shown on the display, with every digit and the decimal point as shown.',
  'Do not round, do not add or drop digits, do not guess hidden digits.',
  'If any digit is unclear, covered by glare, cut off or blurred, set "readable" to false and "display" to null.',
  'Ignore labels, stickers, and anything that is not the main weight display.',
].join(' ');

const SCHEMA = {
  type: 'object',
  properties: {
    readable: { type: 'boolean' },
    display: { type: ['string', 'null'], description: 'The digits and decimal point exactly as shown, e.g. "62.000".' },
    unit: { type: ['string', 'null'], description: 'Unit shown, e.g. "g" or "ct", or null.' },
    confidence: { type: 'integer', minimum: 0, maximum: 100 },
  },
  required: ['readable', 'display', 'unit', 'confidence'],
  additionalProperties: false,
} as const;

@Injectable()
export class OpenAiScaleReader implements ScaleReader {
  private readonly client: OpenAI;

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly calls: AiCallsService,
  ) {
    this.client = new OpenAI({ apiKey: env.OPENAI_API_KEY });
  }

  async read(photo: Buffer, mime: string, ctx: ReadContext): Promise<ScaleReading> {
    const model = this.env.OPENAI_VISION_MODEL!;
    const started = Date.now();
    try {
      const response = await this.client.responses.create({
        model,
        input: [
          {
            role: 'user',
            content: [
              { type: 'input_text', text: PROMPT },
              { type: 'input_image', image_url: `data:${mime};base64,${photo.toString('base64')}`, detail: 'high' },
            ],
          },
        ],
        text: { format: { type: 'json_schema', name: 'scale_reading', strict: true, schema: SCHEMA } },
      });
      const parsed = JSON.parse(response.output_text) as { readable: boolean; display: string | null; confidence: number };
      const latencyMs = Date.now() - started;
      const text = parsed.readable ? parsed.display : null;
      await this.calls.record({
        workshopId: ctx.workshopId,
        purpose: 'scale_read',
        provider: 'openai',
        model,
        input: { bytes: photo.length, mime },
        output: parsed,
        latencyMs,
        ok: true,
      });
      return { text, confidence: parsed.confidence, provider: 'openai', model, simulated: false, latencyMs };
    } catch (error) {
      const latencyMs = Date.now() - started;
      await this.calls.record({
        workshopId: ctx.workshopId,
        purpose: 'scale_read',
        provider: 'openai',
        model,
        input: { bytes: photo.length, mime },
        latencyMs,
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      });
      // A failed read is not a reading: the Checker will block and ask for a retake.
      return { text: null, confidence: null, provider: 'openai', model, simulated: false, latencyMs };
    }
  }
}

/** For development and the demo: no model is called. Labelled simulated everywhere it shows. */
@Injectable()
export class SimulatedScaleReader implements ScaleReader {
  async read(_photo: Buffer, _mime: string, ctx: ReadContext): Promise<ScaleReading> {
    return { text: ctx.simulateAs ?? null, confidence: null, provider: 'simulated', model: 'simulated', simulated: true, latencyMs: 0 };
  }
}

@Global()
@Module({
  providers: [
    AiCallsService,
    SimulatedScaleReader,
    {
      provide: SCALE_READER,
      inject: [ENV, AiCallsService, SimulatedScaleReader],
      useFactory: (env: Env, calls: AiCallsService, sim: SimulatedScaleReader): ScaleReader =>
        env.VISION_DRIVER === 'openai' ? new OpenAiScaleReader(env, calls) : sim,
    },
  ],
  exports: [SCALE_READER, AiCallsService],
})
export class ReadersModule {}
