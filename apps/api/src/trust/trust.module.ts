import { Global, Module } from '@nestjs/common';
import { MeterController, MeterService } from '../messaging/meter.js';
import { OutboxService } from '../messaging/outbox.js';
import { GrievancesService } from './grievances.service.js';
import { PrivacyService } from './privacy.service.js';
import { AccountTrustController, ConfirmNoticeController, GuardianController, NoticeController, OwnerTrustController } from './trust.controller.js';
import { WhatsAppTrustService } from './whatsapp-trust.service.js';

/**
 * DPDP and WhatsApp readiness: the notice, opt-ins, guardians, complaints, the send policy and the
 * cost meter. Global, so confirmations, parties, lots, settlements and the agent can use the policy.
 */
@Global()
@Module({
  controllers: [NoticeController, AccountTrustController, ConfirmNoticeController, GuardianController, OwnerTrustController, MeterController],
  providers: [OutboxService, PrivacyService, GrievancesService, WhatsAppTrustService, MeterService],
  exports: [OutboxService, PrivacyService, GrievancesService, WhatsAppTrustService, MeterService],
})
export class TrustModule {}
