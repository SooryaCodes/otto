import { Global, Module } from '@nestjs/common';
import { z } from 'zod';

const flag = z
  .enum(['true', 'false', '1', '0'])
  .default('false')
  .transform((v) => v === 'true' || v === '1');

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().default(4000),
    /** Express 'trust proxy': 'loopback' locally, 1 behind one proxy (Railway). */
    TRUST_PROXY: z.string().default('loopback'),
    /** Requests per minute per IP before 429. */
    RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(10).default(300),
    /** Extra web origins allowed by CORS, comma separated. */
    CORS_ORIGINS: z.string().default(''),
    LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error']).default('debug'),
    DATABASE_URL: z.string().min(1),
    REDIS_URL: z.string().optional(),
    JWT_SECRET: z.string().min(8),
    LINK_SECRET: z.string().min(8),
    TOOLS_API_KEY: z.string().min(8),
    PUBLIC_WEB_URL: z.string().url().default('http://localhost:3001'),
    PUBLIC_API_URL: z.string().url().default('http://localhost:4000'),

    STORAGE_DRIVER: z.enum(['local', 'supabase']).default('local'),
    STORAGE_DIR: z.string().default('./var/files'),
    SUPABASE_URL: z.string().optional(),
    SUPABASE_SERVICE_KEY: z.string().optional(),
    SUPABASE_BUCKET: z.string().default('otto'),

    VISION_DRIVER: z.enum(['openai', 'simulated']).default('simulated'),
    OPENAI_API_KEY: z.string().optional(),
    OPENAI_VISION_MODEL: z.string().optional(),

    MESSAGING_DRIVER: z.enum(['whatsapp', 'simulated']).default('simulated'),
    WHATSAPP_TOKEN: z.string().optional(),
    WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
    WHATSAPP_VERIFY_TOKEN: z.string().optional(),
    WHATSAPP_APP_SECRET: z.string().optional(),
    WHATSAPP_TEMPLATE_CONFIRM: z.string().default('otto_confirm_weighing'),
    WHATSAPP_GRAPH_VERSION: z.string().default('v23.0'),
    /** Utility templates for money entries and number changes; both carry OK and Problem quick replies. */
    WHATSAPP_TEMPLATE_MONEY: z.string().default('otto_confirm_money'),
    WHATSAPP_TEMPLATE_NUMBER: z.string().default('otto_confirm_number'),
    /**
     * WhatsApp prices before GST, in paise per 1,000 messages (11,500 is ₹0.115 a message), so costs stay integers.
     * India utility rate from 1 Oct 2026: Meta's pricing page
     * (https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing) and Free Press Journal,
     * 30 Sep 2026 (https://www.freepressjournal.in/tech/how-much-does-india-have-to-pay-for-whatsapp-messages-from-october-1).
     * We have not read Meta's own India rate row; check it before billing anyone. Service messages are free for the
     * first 1,000 a month per business number, then charged at the service rate. GST is 18% on top.
     */
    WHATSAPP_UTILITY_PAISE_PER_1000: z.coerce.number().int().min(0).default(11_500),
    WHATSAPP_SERVICE_PAISE_PER_1000: z.coerce.number().int().min(0).default(11_500),
    WHATSAPP_SERVICE_FREE_PER_MONTH: z.coerce.number().int().min(0).default(1000),
    WHATSAPP_GST_BP: z.coerce.number().int().min(0).default(1800),

    AGENT_DRIVER: z.enum(['lyzr', 'simulated']).default('simulated'),
    LYZR_API_KEY: z.string().optional(),
    LYZR_AGENT_ID: z.string().optional(),
    LYZR_BASE_URL: z.string().url().default('https://agent-prod.studio.lyzr.ai'),

    SPEECH_DRIVER: z.enum(['sarvam', 'simulated']).default('simulated'),
    SARVAM_API_KEY: z.string().optional(),
    SARVAM_STT_MODEL: z.string().default('saaras:v4'),
    /** Spoken receipts. bulbul:v3 speaks all five of our languages with one speaker name; bulbul:v4-flash needs a persona name. */
    TTS_DRIVER: z.enum(['sarvam', 'simulated']).default('simulated'),
    SARVAM_TTS_MODEL: z.string().default('bulbul:v3'),
    SARVAM_TTS_SPEAKER: z.string().default('shubh'),

    DEMO_ENABLED: flag,
    SEED_OWNER_PHONE: z.string().default('+911000000000'),
    SEED_OWNER_PASSWORD: z.string().default('otto-demo'),
  })
  .superRefine((env, ctx) => {
    const need = (when: boolean, keys: (keyof typeof env)[], why: string) => {
      if (!when) return;
      for (const key of keys) {
        if (!env[key]) ctx.addIssue({ code: 'custom', path: [key], message: `${String(key)} is required when ${why}` });
      }
    };
    need(env.STORAGE_DRIVER === 'supabase', ['SUPABASE_URL', 'SUPABASE_SERVICE_KEY'], 'STORAGE_DRIVER=supabase');
    need(env.VISION_DRIVER === 'openai', ['OPENAI_API_KEY', 'OPENAI_VISION_MODEL'], 'VISION_DRIVER=openai');
    need(
      env.MESSAGING_DRIVER === 'whatsapp',
      ['WHATSAPP_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_VERIFY_TOKEN', 'WHATSAPP_APP_SECRET'],
      'MESSAGING_DRIVER=whatsapp',
    );
    need(env.AGENT_DRIVER === 'lyzr', ['LYZR_API_KEY', 'LYZR_AGENT_ID'], 'AGENT_DRIVER=lyzr');
    need(env.SPEECH_DRIVER === 'sarvam', ['SARVAM_API_KEY'], 'SPEECH_DRIVER=sarvam');
    need(env.TTS_DRIVER === 'sarvam', ['SARVAM_API_KEY'], 'TTS_DRIVER=sarvam');
    if (env.NODE_ENV === 'production') {
      for (const key of ['JWT_SECRET', 'LINK_SECRET', 'TOOLS_API_KEY'] as const) {
        if (env[key].startsWith('change-me') || env[key].length < 32) {
          ctx.addIssue({ code: 'custom', path: [key], message: `${key} must be a random value of 32 or more characters in production` });
        }
      }
    }
  });

export type Env = z.infer<typeof envSchema>;

export function loadEnv(raw: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) throw new Error(`Invalid environment:\n${z.prettifyError(parsed.error)}`);
  return parsed.data;
}

export const ENV = Symbol('ENV');

@Global()
@Module({
  providers: [{ provide: ENV, useFactory: () => loadEnv() }],
  exports: [ENV],
})
export class EnvModule {}
