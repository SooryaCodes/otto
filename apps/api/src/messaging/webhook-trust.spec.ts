import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { webhookTrusted } from './messenger.js';

const body = Buffer.from('{"entry":[]}');
const sign = (secret: string) => `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;

describe('webhookTrusted', () => {
  it('refuses every webhook in production when there is no app secret to check it', () => {
    expect(webhookTrusted({ production: true }, body, undefined)).toBe(false);
    expect(webhookTrusted({ production: true }, body, sign('anything'))).toBe(false);
  });

  it('lets tests and local runs post without a signature', () => {
    expect(webhookTrusted({ production: false }, body, undefined)).toBe(true);
  });

  it('with an app secret, believes only a body Meta signed with it', () => {
    expect(webhookTrusted({ appSecret: 's3cret', production: true }, body, sign('s3cret'))).toBe(true);
    expect(webhookTrusted({ appSecret: 's3cret', production: true }, body, sign('other'))).toBe(false);
    expect(webhookTrusted({ appSecret: 's3cret', production: false }, body, undefined)).toBe(false);
    expect(webhookTrusted({ appSecret: 's3cret', production: true }, undefined, sign('s3cret'))).toBe(false);
  });
});
