import { StandardSchemaValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { SCALE_READER, type ScaleReader } from '../src/readers/scale-reader.js';

/** What the fake cloud reader returns next. null: echo the phone's reading (as the simulated driver does). */
export const cloud = { next: null as string | null };

export const fakeReader: ScaleReader = {
  async read(_photo, _mime, ctx) {
    const text = cloud.next ?? ctx.simulateAs ?? null;
    cloud.next = null;
    return { text, confidence: 90, provider: 'test', model: 'test', simulated: true, latencyMs: 0 };
  },
};

export async function createApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(SCALE_READER).useValue(fakeReader).compile();
  const app = moduleRef.createNestApplication({ rawBody: true, logger: ['error'] });
  app.setGlobalPrefix('v1');
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  await app.init();
  return app;
}
