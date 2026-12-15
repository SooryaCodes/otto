import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, normalize, resolve } from 'node:path';
import { Global, Inject, Injectable, Module } from '@nestjs/common';
import { createClient } from '@supabase/supabase-js';
import { ENV, type Env } from '../config/env.js';

/** Photos and PDFs. Keys are paths like `ws_x/photos/wgh_y.jpg`. */
export interface FileStore {
  /** Evidence is written once: an existing key is refused unless `replace` is set (sample data only). */
  put(key: string, body: Buffer, contentType: string, opts?: { replace?: boolean }): Promise<void>;
  get(key: string): Promise<Buffer>;
  /** A URL an app can load. Local: served by FilesController. Supabase: a signed URL. */
  url(key: string): Promise<string>;
}

export const FILE_STORE = Symbol('FILE_STORE');

@Injectable()
export class LocalFileStore implements FileStore {
  private readonly root: string;

  constructor(@Inject(ENV) private readonly env: Env) {
    this.root = resolve(env.STORAGE_DIR);
  }

  private path(key: string): string {
    const full = resolve(join(this.root, normalize(key)));
    if (!full.startsWith(this.root)) throw new Error('Invalid storage key');
    return full;
  }

  async put(key: string, body: Buffer, _contentType?: string, opts?: { replace?: boolean }): Promise<void> {
    const full = this.path(key);
    await mkdir(dirname(full), { recursive: true });
    // Same rule as Supabase (upsert off), so a second write to a key fails here too, not first in production.
    await writeFile(full, body, { flag: opts?.replace ? 'w' : 'wx' });
  }

  async get(key: string): Promise<Buffer> {
    return readFile(this.path(key));
  }

  async url(key: string): Promise<string> {
    return `${this.env.PUBLIC_API_URL}/v1/files/${key}`;
  }
}

/**
 * Write once, allowing for redelivery: if the key already holds these exact bytes (WhatsApp sent the
 * same message again), that is not an error. Different bytes under the same key still are.
 */
export async function putSame(store: FileStore, key: string, body: Buffer, contentType: string): Promise<void> {
  try {
    await store.put(key, body, contentType);
  } catch (error) {
    const existing = await store.get(key).catch(() => null);
    if (existing?.equals(body)) return;
    throw error;
  }
}

@Injectable()
export class SupabaseFileStore implements FileStore {
  private readonly client;

  constructor(@Inject(ENV) private readonly env: Env) {
    this.client = createClient(env.SUPABASE_URL!, env.SUPABASE_SERVICE_KEY!, { auth: { persistSession: false } });
  }

  private bucket() {
    return this.client.storage.from(this.env.SUPABASE_BUCKET);
  }

  async put(key: string, body: Buffer, contentType: string, opts?: { replace?: boolean }): Promise<void> {
    const { error } = await this.bucket().upload(key, body, { contentType, upsert: opts?.replace === true });
    if (error) throw new Error(`Storage upload failed: ${error.message}`);
  }

  async get(key: string): Promise<Buffer> {
    const { data, error } = await this.bucket().download(key);
    if (error || !data) throw new Error(`Storage download failed: ${error?.message}`);
    return Buffer.from(await data.arrayBuffer());
  }

  async url(key: string): Promise<string> {
    const { data, error } = await this.bucket().createSignedUrl(key, 60 * 60);
    if (error || !data) throw new Error(`Storage signed URL failed: ${error?.message}`);
    return data.signedUrl;
  }
}

@Global()
@Module({
  providers: [
    LocalFileStore,
    {
      provide: FILE_STORE,
      inject: [ENV, LocalFileStore],
      useFactory: (env: Env, local: LocalFileStore): FileStore => (env.STORAGE_DRIVER === 'supabase' ? new SupabaseFileStore(env) : local),
    },
  ],
  exports: [FILE_STORE, LocalFileStore],
})
export class StorageModule {}
