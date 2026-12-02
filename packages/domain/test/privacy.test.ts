import { describe, expect, it } from 'vitest';
import {
  NOTICE_VERSION,
  TEXT_LANGS,
  guardianWords,
  matchesShown,
  noticeWhatsApp,
  optInWords,
  privacyNotice,
  sha256Hex,
  shareWords,
} from '../src/privacy.js';

describe('privacy texts', () => {
  it('hashes the exact words with SHA-256', () => {
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('has a notice in every language that lists each data item and why, marked as a draft', () => {
    for (const lang of TEXT_LANGS) {
      const n = privacyNotice(lang);
      expect(n.version).toBe(NOTICE_VERSION);
      expect(n.text).toBe(n.lines.join('\n'));
      expect(n.sha256).toBe(sha256Hex(n.text));
      expect(n.lines.filter((l) => l.startsWith('- ')).length).toBe(16);
      expect(n.text).toContain('90');
      expect(n.text).toContain(NOTICE_VERSION);
      expect(n.draft).toBe(true);
      if (lang !== 'en') expect(n.lines.length).toBe(privacyNotice('en').lines.length + 1);
    }
    expect(privacyNotice('en').text).toContain('Draft for a lawyer to review.');
  });

  it('gives each language its own hash, and the same words the same hash', () => {
    const hashes = new Set(TEXT_LANGS.map((l) => privacyNotice(l).sha256));
    expect(hashes.size).toBe(5);
    expect(privacyNotice('ml').sha256).toBe(privacyNotice('ml').sha256);
  });

  it('keeps the WhatsApp notice inside an interactive message body', () => {
    for (const lang of TEXT_LANGS) {
      const n = noticeWhatsApp(lang, 'https://otto.example/n?lang=' + lang);
      expect(n.text.length).toBeLessThanOrEqual(1024);
      expect(n.text).toContain('https://otto.example/n?lang=' + lang);
    }
  });

  it('names the business in the opt-in words, so the hash covers the name', () => {
    const a = optInWords('en', 'Sample Gold Works');
    expect(a.text).toContain('Sample Gold Works');
    expect(a.text).toContain('STOP');
    expect(optInWords('en', 'Other Works').sha256).not.toBe(a.sha256);
    for (const lang of TEXT_LANGS) expect(optInWords(lang, 'X Works').text).toContain('X Works');
  });

  it('names the minor and the workshop in the guardian words', () => {
    for (const lang of TEXT_LANGS) {
      const g = guardianWords(lang, 'Rahul', 'Sample Gold Works');
      expect(g.text).toContain('Rahul');
      expect(g.text).toContain('Sample Gold Works');
      expect(g.text).toContain('18');
    }
  });

  it('checks an acknowledgement against the version and the hash', () => {
    const s = shareWords('ta');
    expect(matchesShown(s, { version: s.version, sha256: s.sha256 })).toBe(true);
    expect(matchesShown(s, { version: s.version, sha256: s.sha256.toUpperCase() })).toBe(true);
    expect(matchesShown(s, { version: 'old', sha256: s.sha256 })).toBe(false);
    expect(matchesShown(s, { version: s.version, sha256: shareWords('en').sha256 })).toBe(false);
  });

  it('writes no em dash and no double hyphen anywhere', () => {
    for (const lang of TEXT_LANGS) {
      for (const t of [privacyNotice(lang).text, noticeWhatsApp(lang, 'u').text, optInWords(lang, 'W').text, guardianWords(lang, 'M', 'W').text, shareWords(lang).text]) {
        expect(t).not.toMatch(/\u2014|-{2}/);
      }
    }
  });
});
