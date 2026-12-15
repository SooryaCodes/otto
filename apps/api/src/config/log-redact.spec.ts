import { describe, expect, it } from 'vitest';
import { hideLinkTokens } from './log-redact.js';

describe('hideLinkTokens', () => {
  it('keeps the path and hides the link key', () => {
    expect(hideLinkTokens('/v1/account?t=eyJhbGciOi.abc.def')).toBe('/v1/account?t=[redacted]');
    expect(hideLinkTokens('/v1/confirm?lang=ml&t=eyJ.x.y&x=1')).toBe('/v1/confirm?lang=ml&t=[redacted]&x=1');
  });

  it('leaves other URLs alone', () => {
    expect(hideLinkTokens('/v1/board?status=open')).toBe('/v1/board?status=open');
    expect(hideLinkTokens('/v1/lots?type=gold')).toBe('/v1/lots?type=gold');
  });
});
