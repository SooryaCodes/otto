import { describe, expect, it } from 'vitest';
import { classifyMessage } from '../src/reply.js';

describe('classifyMessage', () => {
  it('reads a complaint in each language, even next to an OK', () => {
    for (const t of ['complaint', 'I have a complaint about my scrap', 'പരാതി ഉണ്ട്', 'parathi', 'मेरी शिकायत है', 'shikayat hai', 'আমার অভিযোগ আছে', 'nalish', 'புகார்', 'ok but complaint']) {
      expect(classifyMessage(t), t).toBe('complaint');
    }
  });

  it('takes stop only as the whole message', () => {
    for (const t of ['STOP', 'stop.', 'നിർത്തുക', 'बंद करो', 'বন্ধ করো', 'நிறுத்து']) expect(classifyMessage(t), t).toBe('stop');
    expect(classifyMessage('stop the work, weight wrong')).not.toBe('stop');
  });

  it('falls back to OK, Problem or unclear', () => {
    expect(classifyMessage('ശരി')).toBe('ok');
    expect(classifyMessage('wrong')).toBe('problem');
    expect(classifyMessage('call me')).toBe('unclear');
    expect(classifyMessage('')).toBe('unclear');
  });
});

describe('classifyMessage punctuation', () => {
  it('reads a complaint or an OK followed by a colon', () => {
    expect(classifyMessage('complaint: my receipt is wrong')).toBe('complaint');
    expect(classifyMessage('ok: 62 g')).toBe('ok');
  });
});
