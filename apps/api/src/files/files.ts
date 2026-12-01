import { Controller, Get, Inject, Module, NotFoundException, Param, Res } from '@nestjs/common';
import type { Response } from 'express';
import { Public } from '../auth/auth.js';
import { ENV, type Env } from '../config/env.js';
import { LocalFileStore } from '../storage/storage.js';

const TYPES: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf', svg: 'image/svg+xml', ogg: 'audio/ogg', m4a: 'audio/mp4', mp3: 'audio/mpeg', wav: 'audio/wav' };

/** Serves files when STORAGE_DRIVER=local. Keys contain random ids, so they cannot be guessed. Supabase uses signed URLs instead. */
@Controller('files')
export class FilesController {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly local: LocalFileStore,
  ) {}

  @Public()
  @Get('*key')
  async get(@Param('key') key: string | string[], @Res() res: Response) {
    if (this.env.STORAGE_DRIVER !== 'local') throw new NotFoundException();
    const path = Array.isArray(key) ? key.join('/') : key;
    try {
      const body = await this.local.get(path);
      res.setHeader('Content-Type', TYPES[path.split('.').pop() ?? ''] ?? 'application/octet-stream');
      res.setHeader('Cache-Control', 'private, max-age=3600');
      // Files are shown, never run: no scripts even in an SVG.
      res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src data:");
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(body);
    } catch {
      throw new NotFoundException();
    }
  }
}

@Module({ controllers: [FilesController] })
export class FilesModule {}
