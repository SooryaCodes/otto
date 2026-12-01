import { Global, Inject, Injectable, Module } from '@nestjs/common';
import { AiCallsService } from '../ai/ai-calls.service.js';
import { ENV, type Env } from '../config/env.js';
import type { Lang } from '../messaging/texts.js';

export interface SpokenAudio {
  /** The audio, or null when speaking failed (the text receipt has already gone). */
  body: Buffer | null;
  /** audio/ogg; codecs=opus plays as a WhatsApp voice note; audio/mpeg plays as an audio file. */
  mime: string;
  /** True only for Ogg Opus, the one format WhatsApp shows as a voice note. */
  voiceNote: boolean;
  provider: string;
  model: string;
  simulated: boolean;
}

/** Text to speech in the karigar's own language, for spoken receipts. */
export interface TextToSpeech {
  speak(text: string, lang: Lang, workshopId: string): Promise<SpokenAudio>;
}

export const TTS = Symbol('TTS');

const LANG_CODE: Record<Lang, string> = { en: 'en-IN', ml: 'ml-IN', hi: 'hi-IN', bn: 'bn-IN', ta: 'ta-IN' };

/** Sarvam's REST limit per request. Receipts are a sentence or two, far below it. */
const MAX_CHARS = 2500;

/** Ogg pages start with "OggS". Sarvam's docs do not say which container its opus output uses, so we check. */
export function isOgg(body: Buffer): boolean {
  return body.length >= 4 && body.subarray(0, 4).toString('latin1') === 'OggS';
}

/**
 * Sarvam Bulbul (POST /text-to-speech). Asks for Opus at 16 kHz, which WhatsApp plays as a voice note
 * when it comes in an Ogg container; if it does not, asks again for MP3, which WhatsApp plays as audio.
 */
@Injectable()
export class SarvamTts implements TextToSpeech {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly calls: AiCallsService,
  ) {}

  private async request(text: string, lang: Lang, codec: 'opus' | 'mp3', workshopId: string): Promise<Buffer | null> {
    const model = this.env.SARVAM_TTS_MODEL;
    const started = Date.now();
    const body = {
      text: text.slice(0, MAX_CHARS),
      language_code: LANG_CODE[lang],
      model,
      speaker: this.env.SARVAM_TTS_SPEAKER,
      output_audio_codec: codec,
      // Opus is refused at the default 22050 Hz; 16 kHz is plenty for a spoken sentence.
      speech_sample_rate: 16000,
      // Reads numbers such as "62.000" the way people say them.
      enable_preprocessing: true,
    };
    const input = { chars: body.text.length, lang, codec, speaker: body.speaker };
    try {
      const res = await fetch('https://api.sarvam.ai/text-to-speech', {
        method: 'POST',
        headers: { 'api-subscription-key': this.env.SARVAM_API_KEY!, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(30_000),
      });
      const json = (await res.json()) as { request_id?: string | null; audios?: string[]; error?: unknown };
      if (!res.ok || !json.audios?.[0]) throw new Error(`Sarvam ${res.status}: ${JSON.stringify(json.error ?? { audios: json.audios?.length ?? 0 })}`);
      const audio = Buffer.from(json.audios[0], 'base64');
      await this.calls.record({ workshopId, purpose: 'voice_receipt', provider: 'sarvam', model, input, output: { requestId: json.request_id ?? null, bytes: audio.length }, latencyMs: Date.now() - started, ok: true });
      return audio;
    } catch (error) {
      await this.calls.record({ workshopId, purpose: 'voice_receipt', provider: 'sarvam', model, input, latencyMs: Date.now() - started, ok: false, error: error instanceof Error ? error.message : String(error) });
      return null;
    }
  }

  async speak(text: string, lang: Lang, workshopId: string): Promise<SpokenAudio> {
    const base = { provider: 'sarvam', model: this.env.SARVAM_TTS_MODEL, simulated: false };
    const opus = await this.request(text, lang, 'opus', workshopId);
    if (opus && isOgg(opus)) return { ...base, body: opus, mime: 'audio/ogg; codecs=opus', voiceNote: true };
    const mp3 = await this.request(text, lang, 'mp3', workshopId);
    return { ...base, body: mp3, mime: 'audio/mpeg', voiceNote: false };
  }
}

/** No audio is made; the receipt is logged as a simulated voice note so the flow can be seen end to end. */
@Injectable()
export class SimulatedTts implements TextToSpeech {
  async speak(text: string): Promise<SpokenAudio> {
    return { body: Buffer.from(`simulated voice: ${text}`), mime: 'audio/ogg; codecs=opus', voiceNote: true, provider: 'simulated', model: 'simulated', simulated: true };
  }
}

@Global()
@Module({
  providers: [
    SimulatedTts,
    {
      provide: TTS,
      inject: [ENV, AiCallsService, SimulatedTts],
      useFactory: (env: Env, calls: AiCallsService, sim: SimulatedTts): TextToSpeech => (env.TTS_DRIVER === 'sarvam' ? new SarvamTts(env, calls) : sim),
    },
  ],
  exports: [TTS],
})
export class TtsModule {}
