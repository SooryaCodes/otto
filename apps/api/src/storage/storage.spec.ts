import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Env } from '../config/env.js';
import { LocalFileStore, putSame } from './storage.js';

describe('LocalFileStore', () => {
  let dir: string;
  let store: LocalFileStore;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'otto-files-'));
    store = new LocalFileStore({ STORAGE_DIR: dir } as Env);
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it('writes evidence once, like the Supabase bucket: a second write to the same key is refused', async () => {
    await store.put('ws/photos/wgh_1.jpg', Buffer.from('first'), 'image/jpeg');
    await expect(store.put('ws/photos/wgh_1.jpg', Buffer.from('second'), 'image/jpeg')).rejects.toThrow();
    expect((await readFile(join(dir, 'ws/photos/wgh_1.jpg'))).toString()).toBe('first');
  });

  it('replaces a file only when asked (sample data on reset)', async () => {
    await store.put('ws_demo/photos/wgh_demo_1.svg', Buffer.from('old'), 'image/svg+xml', { replace: true });
    await store.put('ws_demo/photos/wgh_demo_1.svg', Buffer.from('new'), 'image/svg+xml', { replace: true });
    expect((await readFile(join(dir, 'ws_demo/photos/wgh_demo_1.svg'))).toString()).toBe('new');
  });

  it('takes a redelivered voice note with the same bytes, and refuses different bytes under its key', async () => {
    await putSame(store, 'ws/voice/wamid.1-pty_1.ogg', Buffer.from('voice'), 'audio/ogg');
    await expect(putSame(store, 'ws/voice/wamid.1-pty_1.ogg', Buffer.from('voice'), 'audio/ogg')).resolves.toBeUndefined();
    await expect(putSame(store, 'ws/voice/wamid.1-pty_1.ogg', Buffer.from('other'), 'audio/ogg')).rejects.toThrow();
  });
});
