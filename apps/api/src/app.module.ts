import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { randomUUID } from 'node:crypto';
import { ThrottlerBehindProxyGuard } from './common/throttle.js';
import { hideLinkTokens } from './config/log-redact.js';
import { LoggerModule } from 'nestjs-pino';
import { AgentModule } from './agent/agent.js';
import { PapersModule } from './papers/papers.js';
import { DisputesModule } from './disputes/disputes.js';
import { RecordsModule } from './records/records.js';
import { EvalModule } from './eval/eval.js';
import { SettlementsModule } from './settlements/settlements.js';
import { SpeechModule } from './speech/speech.js';
import { VoiceOrderModule } from './orders-voice/orders-voice.js';
import { WorkshopModule } from './workshop/workshop.js';
import { AccountModule } from './account/account.js';
import { AuthModule } from './auth/auth.js';
import { BoardModule } from './board/board.js';
import { ErrorFilter } from './common/errors.js';
import { EnvModule, loadEnv } from './config/env.js';
import { ConfirmationsModule } from './confirmations/confirmations.js';
import { DbModule } from './db/db.module.js';
import { DemoModule } from './demo/demo.js';
import { EventsModule } from './events/events.module.js';
import { FilesModule } from './files/files.js';
import { HealthModule } from './health/health.js';
import { LinksModule } from './links/links.js';
import { LotsModule } from './lots/lots.js';
import { MessagingModule } from './messaging/messenger.js';
import { PartiesModule } from './parties/parties.js';
import { ReadersModule } from './readers/scale-reader.js';
import { StorageModule } from './storage/storage.js';
import { WeighingsModule } from './weighings/weighings.js';
import { MoneyModule } from './money/money.js';
import { TrustModule } from './trust/trust.module.js';
import { AwayModule } from './planner/away.js';
import { HallmarkingModule } from './planner/hallmarking.js';
import { TtsModule } from './voice/tts.js';
import { CompliancePapersModule } from './papers/compliance.module.js';

const env = loadEnv();

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: {
        level: env.LOG_LEVEL,
        transport: env.NODE_ENV === 'development' ? { target: 'pino-pretty', options: { singleLine: true } } : undefined,
        redact: ['req.headers.authorization', 'req.headers["x-api-key"]', 'req.headers.cookie', 'req.query.t'],
        serializers: {
          req: (req: { url?: string }) => {
            if (req.url) req.url = hideLinkTokens(req.url);
            return req;
          },
        },
        customProps: () => ({ service: 'otto-api' }),
        genReqId: (req, res) => {
          const id = (req.headers['x-request-id'] as string | undefined) ?? randomUUID();
          res.setHeader('x-request-id', id);
          return id;
        },
      },
    }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: env.RATE_LIMIT_PER_MINUTE }]),
    EnvModule,
    DbModule,
    StorageModule,
    EventsModule,
    LinksModule,
    ReadersModule,
    MessagingModule,
    TrustModule,
    SpeechModule,
    AuthModule,
    HealthModule,
    FilesModule,
    PartiesModule,
    LotsModule,
    WeighingsModule,
    ConfirmationsModule,
    AccountModule,
    BoardModule,
    PapersModule,
    AgentModule,
    DisputesModule,
    RecordsModule,
    EvalModule,
    SettlementsModule,
    VoiceOrderModule,
    WorkshopModule,
    DemoModule,
    MoneyModule,
    TtsModule,
    AwayModule,
    HallmarkingModule,
    CompliancePapersModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: ErrorFilter },
    { provide: APP_GUARD, useClass: ThrottlerBehindProxyGuard },
  ],
})
export class AppModule {}
