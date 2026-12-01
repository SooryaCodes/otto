import { loadEnv } from './env.js';

const base = { DATABASE_URL: 'postgres://x', JWT_SECRET: 'change-me-dev-only', LINK_SECRET: 'change-me-dev-only-links', TOOLS_API_KEY: 'change-me-dev-only-tools' };
const strong = 'k'.repeat(40);

describe('loadEnv', () => {
  it('accepts dev secrets in development', () => {
    expect(loadEnv({ ...base, NODE_ENV: 'development' }).PORT).toBe(4000);
  });

  it('refuses default or short secrets in production', () => {
    expect(() => loadEnv({ ...base, NODE_ENV: 'production' })).toThrow(/JWT_SECRET must be a random value/);
    expect(() => loadEnv({ ...base, NODE_ENV: 'production', JWT_SECRET: strong, LINK_SECRET: strong, TOOLS_API_KEY: 'short-key-123' })).toThrow(/TOOLS_API_KEY/);
    expect(loadEnv({ ...base, NODE_ENV: 'production', JWT_SECRET: strong, LINK_SECRET: strong, TOOLS_API_KEY: strong }).NODE_ENV).toBe('production');
  });

  it('requires the keys of every real driver it switches on', () => {
    expect(() => loadEnv({ ...base, VISION_DRIVER: 'openai' })).toThrow(/OPENAI_API_KEY is required/);
    expect(() => loadEnv({ ...base, MESSAGING_DRIVER: 'whatsapp' })).toThrow(/WHATSAPP_TOKEN is required/);
    expect(() => loadEnv({ ...base, TTS_DRIVER: 'sarvam' })).toThrow(/SARVAM_API_KEY is required when TTS_DRIVER=sarvam/);
  });
});
