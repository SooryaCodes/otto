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

describe('classifyReply with negation and script spellings', () => {
  it('never reads "not right" as OK', () => {
    for (const t of ['ঠিক নেই', 'thik nei', 'not ok', 'ok alla', 'sheri alla', 'sahi nahi hai', 'सही नहीं है', 'சரி இல்லை', 'না ঠিক না']) {
      expect(classifyReply(t), t).toBe('problem');
    }
  });

  it('reads OK written in each script, and common misspellings', () => {
    for (const t of ['okey', 'ഓക്കെ', 'ओके', 'ওকে', 'ஓகே', 'sheriyanu', 'hya', 'aamaa', 'சரியா இருக்கு']) expect(classifyReply(t), t).toBe('ok');
  });

  it('keeps questions and mixed replies unclear', () => {
    for (const t of ['சரியா?', 'ok na', 'ok but 2 grams less', 'ठीक है पर 1 ग्राम कम']) expect(classifyReply(t), t).toBe('unclear');
  });
});
