import { Controller, Inject, Injectable, Module, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { and, eq } from 'drizzle-orm';
import OpenAI from 'openai';
import { AiCallsService } from '../ai/ai-calls.service.js';
import { type AuthUser, CurrentUser } from '../auth/auth.js';
import { AppError } from '../common/errors.js';
import { ENV, type Env } from '../config/env.js';
import { DB, type Db } from '../db/db.module.js';
import { parties } from '../db/schema.js';
import type { Lang } from '../messaging/texts.js';
import { SPEECH, type SpeechToText } from '../speech/speech.js';

const SCHEMA = {
  type: 'object',
  properties: {
    shopName: { type: ['string', 'null'] },
    ref: { type: ['string', 'null'] },
    occasionDate: { type: ['string', 'null'], description: 'YYYY-MM-DD if a date was said' },
    lines: {
      type: 'array',
      items: {
        type: 'object',
        properties: { item: { type: 'string' }, qty: { type: 'integer' }, unit: { type: 'string', enum: ['piece', 'pair', 'set'] }, targetWeight: { type: ['string', 'null'], description: 'grams with three decimals if said' } },
        required: ['item', 'qty', 'unit', 'targetWeight'],
        additionalProperties: false,
      },
    },
    unclear: { type: 'array', items: { type: 'string' }, description: 'Anything not understood, to ask the owner' },
  },
  required: ['shopName', 'ref', 'occasionDate', 'lines', 'unclear'],
  additionalProperties: false,
} as const;

/** "Wednesday, 2026-12-16": with the weekday, "next Friday" lands on a Friday. Dates are IST calendar days. */
export function todayWithWeekday(now = new Date()): string {
  const day = new Date(now.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);
  const weekday = new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
  return `${weekday}, ${day}`;
}

/**
 * The owner speaks an order in Malayalam (or any of the five languages). Speech becomes text (Sarvam),
 * text becomes a draft order (a model with a strict schema), and the owner checks it before it is created.
 * Nothing is created here.
 */
@Injectable()
export class VoiceOrderService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(DB) private readonly db: Db,
    @Inject(SPEECH) private readonly speech: SpeechToText,
    private readonly calls: AiCallsService,
  ) {}

  async draft(user: AuthUser, audio: { buffer: Buffer; mimetype: string }) {
    const lang = (['en', 'ml', 'hi', 'bn', 'ta'].includes(user.language) ? user.language : 'ml') as Lang;
    const transcript = await this.speech.transcribe(audio.buffer, audio.mimetype, lang, user.workshopId);
    if (transcript.simulated || this.env.VISION_DRIVER !== 'openai') {
      return { simulated: true, transcript: transcript.text, draft: null, note: 'Speech or the order reader is simulated. Set SPEECH_DRIVER=sarvam and VISION_DRIVER=openai.' };
    }
    if (!transcript.text) throw new AppError('NOT_HEARD', 'The voice note could not be understood. Try again or type the order.');
    const shops = await this.db.select({ id: parties.id, name: parties.name }).from(parties).where(and(eq(parties.workshopId, user.workshopId), eq(parties.type, 'shop')));
    const client = new OpenAI({ apiKey: this.env.OPENAI_API_KEY });
    const model = this.env.OPENAI_VISION_MODEL!;
    const started = Date.now();
    const prompt = `Turn this jewellery job-work order, spoken by a workshop owner, into structured data. Known shops: ${shops.map((s) => s.name).join(', ') || 'none'}. Today is ${todayWithWeekday()} (India). Never invent weights, quantities or dates that were not said; list anything unclear.\n\n"${transcript.text}"`;
    const response = await client.responses.create({ model, input: prompt, text: { format: { type: 'json_schema', name: 'order', strict: true, schema: SCHEMA } } });
    const parsed = JSON.parse(response.output_text) as { shopName: string | null; ref: string | null; occasionDate: string | null; lines: { item: string; qty: number; unit: string; targetWeight: string | null }[]; unclear: string[] };
    await this.calls.record({ workshopId: user.workshopId, purpose: 'voice_order', provider: 'openai', model, input: { transcript: transcript.text }, output: parsed, latencyMs: Date.now() - started, ok: true });
    const shop = shops.find((s) => parsed.shopName && s.name.toLowerCase().includes(parsed.shopName.toLowerCase()));
    return { simulated: false, transcript: transcript.text, draft: { ...parsed, shopId: shop?.id ?? null } };
  }
}

@Controller('orders')
export class VoiceOrderController {
  constructor(private readonly voice: VoiceOrderService) {}

  /** Returns a draft order for the owner to check; POST /orders creates it. */
  @Post('voice')
  @UseInterceptors(FileInterceptor('audio', { limits: { fileSize: 10 * 1024 * 1024 } }))
  draft(@CurrentUser() user: AuthUser, @UploadedFile() audio: { buffer: Buffer; mimetype: string }) {
    if (!audio?.buffer?.length) throw new AppError('AUDIO_MISSING', 'Attach the voice note');
    return this.voice.draft(user, audio);
  }
}

@Module({ controllers: [VoiceOrderController], providers: [VoiceOrderService] })
export class VoiceOrderModule {}
