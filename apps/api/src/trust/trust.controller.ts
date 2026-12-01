import { Body, Controller, Get, HttpStatus, Inject, Param, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { TEXT_LANGS, type TextLang, privacyNotice } from '@otto/domain';
import argon2 from 'argon2';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { type AuthUser, CurrentUser, Public } from '../auth/auth.js';
import { AppError } from '../common/errors.js';
import { DB, type Db } from '../db/db.module.js';
import { parties } from '../db/schema.js';
import { LinksService } from '../links/links.js';
import { partyView } from '../parties/parties.js';
import { GrievancesService } from './grievances.service.js';
import { PrivacyService } from './privacy.service.js';

const lang = z.enum(TEXT_LANGS as [TextLang, ...TextLang[]]);
const shownSchema = z.object({ version: z.string().min(1).max(80), sha256: z.string().regex(/^[0-9a-fA-F]{64}$/), lang });
const langQuery = z.object({ lang: lang.optional(), t: z.string().optional() });
const whatsappSchema = shownSchema.extend({ decision: z.enum(['agree', 'withdraw']) });
const grievanceSchema = z.object({ text: z.string().trim().min(5).max(1000), lotId: z.string().max(40).optional() });
const guardianSchema = shownSchema.extend({ decision: z.enum(['agree', 'refuse']) });
const benchNoticeSchema = shownSchema.extend({ partyId: z.string(), pin: z.string().regex(/^[0-9]{4}$/) });
const optInSchema = z.object({ subject: z.enum(['self', 'guardian']).default('self'), channel: z.enum(['in_person', 'paper']), decision: z.enum(['agree', 'withdraw']).default('agree') });
const noticeShownSchema = z.object({ channel: z.enum(['in_person', 'paper']) });
const grievanceListQuery = z.object({ status: z.enum(['open', 'answered']).optional() });
const answerSchema = z.object({ answer: z.string().trim().min(2).max(1000) });

/** The privacy notice, open to anyone, in any of the five languages. */
@Controller()
export class NoticeController {
  @Public()
  @Get('notice')
  notice(@Query({ schema: langQuery }) q: z.infer<typeof langQuery>) {
    return privacyNotice(q.lang ?? 'en');
  }
}

/** The karigar's privacy choices and complaints, from his own signed account link. */
@Controller('account')
export class AccountTrustController {
  constructor(
    private readonly links: LinksService,
    private readonly privacy: PrivacyService,
    private readonly grievances: GrievancesService,
  ) {}

  @Public()
  @Get('privacy')
  view(@Query({ schema: langQuery }) q: z.infer<typeof langQuery>) {
    const c = this.links.verify(q.t ?? '', 'account');
    return this.privacy.accountView(c.workshopId, c.partyId, q.lang);
  }

  @Public()
  @Post('notice')
  read(@Query('t') t: string, @Body({ schema: shownSchema }) body: z.infer<typeof shownSchema>) {
    const c = this.links.verify(t, 'account');
    return this.privacy.readNotice(c.workshopId, c.partyId, body, 'link');
  }

  /** Agreeing or stopping WhatsApp messages is one tap either way. */
  @Public()
  @Post('whatsapp')
  async whatsapp(@Query('t') t: string, @Body({ schema: whatsappSchema }) body: z.infer<typeof whatsappSchema>) {
    const c = this.links.verify(t, 'account');
    const words = await this.privacy.optInWordsFor(c.workshopId, body.lang);
    this.privacy.verify(words, body);
    await this.privacy.recordOptIn(c.workshopId, c.partyId, { subject: 'self', decision: body.decision === 'agree' ? 'agreed' : 'withdrawn', channel: 'link', shown: words });
    return (await this.privacy.accountView(c.workshopId, c.partyId, body.lang)).whatsapp;
  }

  @Public()
  @Get('grievances')
  list(@Query('t') t: string) {
    const c = this.links.verify(t, 'account');
    return this.grievances.forParty(c.workshopId, c.partyId);
  }

  @Public()
  @Post('grievances')
  raise(@Query('t') t: string, @Body({ schema: grievanceSchema }) body: z.infer<typeof grievanceSchema>) {
    const c = this.links.verify(t, 'account');
    return this.grievances.raise(c.workshopId, c.partyId, { text: body.text, lotId: body.lotId ?? null, via: 'link' });
  }
}

/** The notice before a first confirmation, read on the confirm page or at the bench. */
@Controller()
export class ConfirmNoticeController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly links: LinksService,
    private readonly privacy: PrivacyService,
  ) {}

  @Public()
  @Post('confirm/:token/notice')
  async confirmLink(@Param('token') token: string, @Body({ schema: shownSchema }) body: z.infer<typeof shownSchema>) {
    const c = this.links.verify(token, 'confirm');
    return this.privacy.readNotice(c.workshopId, c.partyId, body, 'link');
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('bench/notice')
  async bench(@Body({ schema: benchNoticeSchema }) body: z.infer<typeof benchNoticeSchema>) {
    const [p] = await this.db.select().from(parties).where(eq(parties.id, body.partyId));
    if (!p?.benchPinHash || !(await argon2.verify(p.benchPinHash, body.pin))) throw new AppError('BAD_PIN', 'Wrong PIN', HttpStatus.UNAUTHORIZED);
    return this.privacy.readNotice(p.workshopId, p.id, body, 'bench');
  }
}

/** A guardian's consent for a person under 18, by the signed link sent to the guardian's own number. */
@Controller('guardian')
export class GuardianController {
  constructor(
    private readonly links: LinksService,
    private readonly privacy: PrivacyService,
  ) {}

  @Public()
  @Get(':token')
  async view(@Param('token') token: string, @Query({ schema: langQuery }) q: z.infer<typeof langQuery>) {
    const c = this.links.verify(token, 'guardian');
    const p = await this.privacy.party(c.workshopId, c.partyId);
    const l = q.lang ?? p.language;
    return {
      minor: { id: p.id, name: p.name, language: p.language },
      workshop: { name: await this.privacy.workshopName(c.workshopId) },
      guardian: { name: p.guardianName ?? '', status: p.guardianStatus ?? 'pending' },
      words: await this.privacy.guardianWordsFor(p, l),
      notice: privacyNotice(l),
    };
  }

  @Public()
  @Post(':token')
  async decide(@Param('token') token: string, @Body({ schema: guardianSchema }) body: z.infer<typeof guardianSchema>) {
    const c = this.links.verify(token, 'guardian');
    const r = await this.privacy.guardianDecide(c.workshopId, c.partyId, body.decision === 'agree' ? 'agreed' : 'refused', 'link', body);
    return { status: r.status };
  }
}

/** The owner's side: opt-ins recorded in person, the guardian request, and complaints with their clock. */
@Controller()
export class OwnerTrustController {
  constructor(
    private readonly privacy: PrivacyService,
    private readonly grievances: GrievancesService,
  ) {}

  /** The words to show a person before recording that they agreed in person or on paper. */
  @Get('whatsapp/opt-in-words')
  words(@CurrentUser() user: AuthUser, @Query({ schema: langQuery }) q: z.infer<typeof langQuery>) {
    return this.privacy.optInWordsFor(user.workshopId, q.lang ?? 'en');
  }

  @Post('parties/:id/opt-in')
  async optIn(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body({ schema: optInSchema }) body: z.infer<typeof optInSchema>) {
    const p = await this.privacy.party(user.workshopId, id);
    if (body.subject === 'guardian' && !p.under18) throw new AppError('NOT_UNDER_18', 'This person has no guardian');
    const words = await this.privacy.optInWordsFor(user.workshopId, p.language);
    await this.privacy.recordOptIn(user.workshopId, id, { subject: body.subject, decision: body.decision === 'agree' ? 'agreed' : 'withdrawn', channel: body.channel, shown: words });
    return partyView(await this.privacy.party(user.workshopId, id));
  }

  /** He was shown the full notice in his language, on the owner's phone or on paper. */
  @Post('parties/:id/notice')
  async noticeShown(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body({ schema: noticeShownSchema }) body: z.infer<typeof noticeShownSchema>) {
    await this.privacy.noticeShownInPerson(user.workshopId, id, body.channel);
    return partyView(await this.privacy.party(user.workshopId, id));
  }

  @Post('parties/:id/guardian/request')
  guardianRequest(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.privacy.requestGuardian(user.workshopId, id);
  }

  @Get('grievances')
  list(@CurrentUser() user: AuthUser, @Query({ schema: grievanceListQuery }) q: z.infer<typeof grievanceListQuery>) {
    return this.grievances.list(user.workshopId, q.status);
  }

  @Post('grievances/:id/answer')
  answer(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body({ schema: answerSchema }) body: z.infer<typeof answerSchema>) {
    return this.grievances.answer(user.workshopId, id, body.answer, user.id);
  }
}
