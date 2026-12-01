import { describe, expect, it } from 'vitest';
import { type Lang, confirmText, receiptText, templateSlots } from './texts.js';

const base = { weight: '62.000', item: 'Chain', purity: '22K', due: null, link: 'https://otto.example/c/x' };
const langs: Lang[] = ['en', 'ml', 'hi', 'bn', 'ta'];

describe('confirm text', () => {
  it('stays as before for a plain weighing', () => {
    expect(confirmText('en', 'issue', base)).toBe('Gold given to you: 62.000 g, 22K, Chain.\nReply OK if this is right, or Problem.\nhttps://otto.example/c/x');
  });

  it('shows touch, stones and net in every language, with the numbers unchanged', () => {
    const t = { ...base, weight: '51.000', touch: '91.20', stones: { count: 24, carats: '7.50' }, net: '49.500' };
    expect(confirmText('en', 'return', t)).toContain('Gold you returned: 51.000 g gross, stones 24, 7.50 ct, net 49.500 g, touch 91.20, 22K, Chain.');
    for (const lang of langs) {
      const text = confirmText(lang, 'return', t);
      for (const n of ['51.000', '7.50 ct', '49.500', '91.20']) expect(text).toContain(n);
    }
  });

  it('says silver for a silver lot', () => {
    expect(confirmText('en', 'issue', { ...base, metal: 'silver', purity: 'silver 925' })).toMatch(/^Silver given to you: 62.000 g/);
    for (const lang of langs) expect(confirmText(lang, 'issue', { ...base, metal: 'silver' })).not.toBe(confirmText(lang, 'issue', base));
    expect(receiptText('en', '10.000', 'Anklets', '92.500', 'Sample Gold Works', 'silver')).toContain('92.500 g of pure silver');
  });

  it('fits touch and stones into the approved template slots', () => {
    expect(templateSlots('en', { ...base, touch: '91.70', stones: { count: null, carats: '7.50' }, net: '49.500' })).toEqual({ purity: '22K, touch 91.70', item: 'Chain (stones 7.50 ct, net 49.500 g)' });
    expect(templateSlots('en', base)).toEqual({ purity: '22K', item: 'Chain' });
  });
});
