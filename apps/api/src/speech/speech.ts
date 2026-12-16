import { Global, Inject, Injectable, Module } from '@nestjs/common';
import { AiCallsService } from '../ai/ai-calls.service.js';
import { ENV, type Env } from '../config/env.js';
import type { Lang } from '../messaging/texts.js';

export interface Transcript {
  text: string | null;
  language: string | null;
  provider: string;
  model: string;
  simulated: boolean;
}

/**
 * Voice notes from karigars, in their own language. 'auto' lets the model find the language: an owner's
 * app language says nothing about the language he speaks an order in.
 */
export interface SpeechToText {
  transcribe(audio: Buffer, mime: string, lang: Lang | 'auto', workshopId: string): Promise<Transcript>;
}

export const SPEECH = Symbol('SPEECH');

const LANG_CODE: Record<Lang | 'auto', string> = { en: 'en-IN', ml: 'ml-IN', hi: 'hi-IN', bn: 'bn-IN', ta: 'ta-IN', auto: 'unknown' };

/** Sarvam speech to text (REST, clips up to 30 seconds), built for Indian languages and mixed speech. */
@Injectable()
export class SarvamSpeech implements SpeechToText {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly calls: AiCallsService,
  ) {}

  async transcribe(audio: Buffer, mime: string, lang: Lang | 'auto', workshopId: string): Promise<Transcript> {
    const model = this.env.SARVAM_STT_MODEL;
    const started = Date.now();
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(audio)], { type: mime }), mime.includes('ogg') ? 'voice.ogg' : 'voice.m4a');
    form.append('model', model);
    form.append('language_code', LANG_CODE[lang]);
    // Saaras transcribes in the speaker's language and writes spoken numbers as digits.
    if (model.startsWith('saaras')) form.append('mode', 'transcribe');
    try {
      const res = await fetch('https://api.sarvam.ai/speech-to-text', { method: 'POST', headers: { 'api-subscription-key': this.env.SARVAM_API_KEY! }, body: form, signal: AbortSignal.timeout(60_000) });
      const json = (await res.json()) as { transcript?: string; language_code?: string; error?: unknown };
      if (!res.ok) throw new Error(`Sarvam ${res.status}: ${JSON.stringify(json.error ?? json)}`);
      await this.calls.record({ workshopId, purpose: 'voice_reply', provider: 'sarvam', model, input: { bytes: audio.length, mime, lang }, output: json, latencyMs: Date.now() - started, ok: true });
      return { text: json.transcript ?? null, language: json.language_code ?? (lang === 'auto' ? null : LANG_CODE[lang]), provider: 'sarvam', model, simulated: false };
    } catch (error) {
      await this.calls.record({ workshopId, purpose: 'voice_reply', provider: 'sarvam', model, input: { bytes: audio.length, mime, lang }, latencyMs: Date.now() - started, ok: false, error: error instanceof Error ? error.message : String(error) });
      return { text: null, language: null, provider: 'sarvam', model, simulated: false };
    }
  }
}

@Injectable()
export class SimulatedSpeech implements SpeechToText {
  async transcribe(): Promise<Transcript> {
    return { text: null, language: null, provider: 'simulated', model: 'simulated', simulated: true };
  }
}

@Global()
@Module({
  providers: [
    SimulatedSpeech,
    {
      provide: SPEECH,
      inject: [ENV, AiCallsService, SimulatedSpeech],
      useFactory: (env: Env, calls: AiCallsService, sim: SimulatedSpeech): SpeechToText => (env.SPEECH_DRIVER === 'sarvam' ? new SarvamSpeech(env, calls) : sim),
    },
  ],
  exports: [SPEECH],
})
export class SpeechModule {}
