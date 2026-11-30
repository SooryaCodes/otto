import { StandardSchemaValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { MESSENGER, type Messenger, SimulatedMessenger } from '../src/messaging/messenger.js';
import { SCALE_READER, type ScaleReader } from '../src/readers/scale-reader.js';
import { SPEECH, type SpeechToText } from '../src/speech/speech.js';

/** What the fake cloud reader returns next. null: echo the phone's reading (as the simulated driver does). */
export const cloud = { next: null as string | null };

export const fakeReader: ScaleReader = {
  async read(_photo, _mime, ctx) {
    const text = cloud.next ?? ctx.simulateAs ?? null;
    cloud.next = null;
    return { text, confidence: 90, provider: 'test', model: 'test', simulated: true, latencyMs: 0 };
  },
};

/** What the fake speech driver hears next in a voice note. */
export const heard = { next: null as string | null };

export const fakeSpeech: SpeechToText = {
  async transcribe() {
    const text = heard.next;
    heard.next = null;
    return { text, language: null, provider: 'test', model: 'test', simulated: true };
  },
};

/** voice: a messenger that can download voice notes, with the fake speech driver. */
export async function createApp(opts: { voice?: boolean } = {}): Promise<INestApplication> {
  let builder = Test.createTestingModule({ imports: [AppModule] }).overrideProvider(SCALE_READER).useValue(fakeReader);
  if (opts.voice) {
    builder = builder
      .overrideProvider(SPEECH)
      .useValue(fakeSpeech)
      .overrideProvider(MESSENGER)
      .useFactory({
        inject: [SimulatedMessenger],
        factory: (sim: SimulatedMessenger): Messenger => {
          const m = Object.create(sim) as Messenger;
          m.downloadMedia = async () => ({ body: Buffer.from('voice'), mime: 'audio/ogg' });
          return m;
        },
      });
  }
  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication({ rawBody: true, logger: ['error'] });
  app.setGlobalPrefix('v1');
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  await app.init();
  return app;
}
