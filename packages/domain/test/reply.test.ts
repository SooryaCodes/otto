import { describe, expect, it } from 'vitest';
import { classifyReply } from '../src/reply.js';

describe('classifyReply', () => {
  it('reads OK in each language', () => {
    for (const t of ['OK', 'ok.', 'ശരി', 'ശരിയാണ്', 'ठीक है', 'হ্যাঁ ঠিক আছে', 'சரி', 'Sheri', 'theek hai']) {
      expect(classifyReply(t), t).toBe('ok');
    }
  });

  it('reads a problem in each language', () => {
    for (const t of ['Problem', 'wrong weight', 'തെറ്റ്', 'गलत है', 'ভুল', 'தவறு', 'illa']) {
      expect(classifyReply(t), t).toBe('problem');
    }
  });

  it('sends anything mixed or unknown to a person', () => {
    expect(classifyReply('ok but 2 grams less')).toBe('unclear');
    expect(classifyReply('call me')).toBe('unclear');
    expect(classifyReply('')).toBe('unclear');
    expect(classifyReply(null)).toBe('unclear');
  });
});
