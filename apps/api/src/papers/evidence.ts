import { Controller, Get, Inject, Injectable, Param, Res } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { Response } from 'express';
import { type AuthUser, CurrentUser } from '../auth/auth.js';
import { notFound } from '../common/errors.js';
import { DB, type Db } from '../db/db.module.js';
import { parties, workshops } from '../db/schema.js';
import { EventsService } from '../events/events.service.js';
import { type EvidenceFile, lotEvidenceFile, partyEvidenceFile } from '../lots/evidence-record.js';
import { LotsService } from '../lots/lots.js';
import { PapersService } from './papers.js';
import { type EvidencePaper, renderEvidence } from './sheets.js';

interface Facts {
  id: string;
  direction: string;
  kind: string;
  weight: string | null;
  status: string;
  photoSha256: string;
  capturedAt: string | null;
  lockedAt: string | null;
  confirmations: { side: string; via: string; decision: string }[];
  lotId?: string;
}

const istTime = (iso: string | null | undefined) => (iso ? `${new Date(new Date(iso).getTime() + 5.5 * 3600_000).toISOString().slice(0, 16).replace('T', ' ')} IST` : null);

/** The evidence file as a PDF: the hash report, the record, and Part A of the certificate filled in from the system. */
@Injectable()
export class EvidenceService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly lotsService: LotsService,
    private readonly events: EventsService,
  ) {}

  async party(workshopId: string, id: string) {
    const [p] = await this.db.select({ id: parties.id, name: parties.name, type: parties.type }).from(parties).where(and(eq(parties.workshopId, workshopId), eq(parties.id, id)));
    if (!p) throw notFound('Person');
    return p;
  }

  lotFile(workshopId: string, lotId: string) {
    return lotEvidenceFile(this.lotsService, this.events, workshopId, lotId);
  }

  async partyFile(workshopId: string, partyId: string) {
    return partyEvidenceFile(this.lotsService, this.events, workshopId, await this.party(workshopId, partyId));
  }

  async paper(user: AuthUser, file: EvidenceFile, heading: { title: string; subtitle: string; facts: [string, string][]; lotRefs?: Map<string, string> }): Promise<EvidencePaper> {
    const [ws] = await this.db.select().from(workshops).where(eq(workshops.id, user.workshopId));
    const record = file.record as { weighings: Facts[]; events: { seq: number; hash: string; payload: { type?: string; at?: string } }[] };
    const chain = file.integrity.workshopChain;
    return {
      title: heading.title,
      subtitle: heading.subtitle,
      generatedAt: istTime(file.generatedAt)!,
      recordSha256: file.integrity.recordSha256,
      chain: { length: chain.length, headSeq: chain.headSeq, headHash: chain.headHash, ok: chain.verify.ok },
      facts: heading.facts,
      weighings: record.weighings.map((w) => ({
        lot: w.lotId ? heading.lotRefs?.get(w.lotId) : undefined,
        direction: w.direction,
        kind: w.kind,
        weight: w.weight,
        status: w.status,
        capturedAt: istTime(w.capturedAt),
        lockedAt: istTime(w.lockedAt),
        photoSha256: w.photoSha256,
        confirmedVia: w.confirmations.map((c) => `${c.side === 'giver' ? 'Workshop' : 'Karigar'} ${c.decision === 'ok' ? 'OK' : 'problem'} by ${c.via}`).join('; ') || 'Nobody yet',
      })),
      events: record.events.map((e) => ({ seq: e.seq, type: e.payload.type ?? '', at: istTime(e.payload.at) ?? '', hash: e.hash })),
      certificate: {
        name: user.name || null,
        employedAt: ws ? [ws.name, ws.address].filter(Boolean).join(', ') : null,
        workshopId: user.workshopId,
        model: 'Otto server software with a PostgreSQL database',
        otherInfo: 'Entries made in the Otto app and on WhatsApp, each signed by both sides and hash-chained with SHA-256; exported by the server',
      },
      footer: `Otto evidence record ${file.integrity.recordSha256.slice(0, 16)}. Draft for a lawyer to review.`,
    };
  }
}

@Controller()
export class EvidenceController {
  constructor(
    private readonly evidence: EvidenceService,
    private readonly papers: PapersService,
  ) {}

  private async send(res: Response, paper: EvidencePaper, name: string) {
    const pdf = await this.papers.pdf(renderEvidence(paper), { flow: true, footer: paper.footer });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
    res.setHeader('X-Otto-Record-Sha256', paper.recordSha256);
    res.send(pdf);
  }

  /** The lot's evidence as a PDF, with the same record SHA-256 as GET /lots/:id/evidence. */
  @Get('lots/:id/evidence/pdf')
  async lotPdf(@CurrentUser() user: AuthUser, @Param('id') id: string, @Res() res: Response) {
    const file = await this.evidence.lotFile(user.workshopId, id);
    const lot = file.record.lot as { ref: string; item: string; karigar: { name: string }; purityPpt: number; status: string; issued: string; returned: string; loss: { loss: string } | null };
    const paper = await this.evidence.paper(user, file, {
      title: `Evidence record: lot ${lot.ref}`,
      subtitle: `${lot.item} · ${lot.karigar.name}`,
      facts: [
        ['Lot', `${lot.ref}: ${lot.item}`],
        ['Karigar', lot.karigar.name],
        ['Purity', `${lot.purityPpt} parts per thousand`],
        ['Status', lot.status],
        ['Given', `${lot.issued} g`],
        ['Back', `${lot.returned} g`],
        ['Loss', lot.loss ? `${lot.loss.loss} g` : 'Not final until the lot is closed'],
      ],
    });
    await this.send(res, paper, `otto-evidence-${lot.ref}.pdf`);
  }

  /** A karigar's whole account with this workshop, as an evidence file (JSON). */
  @Get('parties/:id/evidence')
  async partyJson(@CurrentUser() user: AuthUser, @Param('id') id: string, @Res({ passthrough: true }) res: Response) {
    const file = await this.evidence.partyFile(user.workshopId, id);
    res.setHeader('Content-Disposition', `attachment; filename="otto-evidence-account-${id}.json"`);
    return file;
  }

  @Get('parties/:id/evidence/pdf')
  async partyPdf(@CurrentUser() user: AuthUser, @Param('id') id: string, @Res() res: Response) {
    const file = await this.evidence.partyFile(user.workshopId, id);
    const rec = file.record as { party: { name: string; type: string }; lots: { id: string; ref: string; item: string; status: string; issued: string; returned: string }[] };
    const paper = await this.evidence.paper(user, file, {
      title: `Evidence record: ${rec.party.name}'s account`,
      subtitle: `${rec.lots.length} lots with this workshop`,
      facts: [['Name', rec.party.name], ['Role', rec.party.type], ...rec.lots.map((l): [string, string] => [`Lot ${l.ref}`, `${l.item}, ${l.status}: given ${l.issued} g, back ${l.returned} g`])],
      lotRefs: new Map(rec.lots.map((l) => [l.id, l.ref])),
    });
    await this.send(res, paper, `otto-evidence-account-${id}.pdf`);
  }
}
