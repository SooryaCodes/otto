import { Controller, Inject, Module, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { type AuthUser, CurrentUser } from '../auth/auth.js';
import { AppError } from '../common/errors.js';
import { SCALE_READER, type ScaleReader } from '../readers/scale-reader.js';

/** Reads one photo with the cloud reader and nothing else (no weighing is stored). Used by eval/run.mjs. */
@Controller('eval')
export class EvalController {
  constructor(@Inject(SCALE_READER) private readonly reader: ScaleReader) {}

  @Post('read')
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: 8 * 1024 * 1024 } }))
  async read(@CurrentUser() user: AuthUser, @UploadedFile() photo: { buffer: Buffer; mimetype: string }) {
    if (!photo?.buffer?.length) throw new AppError('PHOTO_MISSING', 'Attach a photo');
    return this.reader.read(photo.buffer, photo.mimetype, { workshopId: user.workshopId });
  }
}

@Module({ controllers: [EvalController] })
export class EvalModule {}
