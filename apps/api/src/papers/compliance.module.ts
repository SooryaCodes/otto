import { Module } from '@nestjs/common';
import { LotsModule } from '../lots/lots.js';
import { CaExportsController, CaExportsService } from './ca-exports.js';
import { EvidenceController, EvidenceService } from './evidence.js';
import { EwayController, EwayService } from './eway.js';
import { HuidsController, HuidsService } from './huids.js';
import { PaperSettingsController, PaperSettingsService } from './paper-settings.js';
import { PapersModule } from './papers.js';
import { SaleBillController, SaleBillService } from './sale-bill.js';
import { TripsController, TripsService } from './trips.js';

/**
 * Papers a CA, a court or BIS asks for: the evidence PDF with Part A of the Section 63(4)
 * certificate, HUIDs and the sale bill, hallmarking trips, the Kerala e-way check, the record of
 * gold held, entrusted and in hand, ITC-04 rows and Tally vouchers.
 */
@Module({
  imports: [LotsModule, PapersModule],
  controllers: [PaperSettingsController, HuidsController, TripsController, EwayController, CaExportsController, SaleBillController, EvidenceController],
  providers: [PaperSettingsService, HuidsService, TripsService, EwayService, CaExportsService, SaleBillService, EvidenceService],
  exports: [PaperSettingsService, HuidsService, EwayService],
})
export class CompliancePapersModule {}
