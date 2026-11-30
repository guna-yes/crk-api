import { BadRequestException } from '@nestjs/common';
import { memoryStorage } from 'multer';
import type { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';

export const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
export const VIDEO_TYPES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 60 * 1024 * 1024;

export const galleryMediaMulterOptions: MulterOptions = {
  storage: memoryStorage(),
  limits: { fileSize: MAX_VIDEO_BYTES },
  fileFilter: (_req, file, callback) => {
    if (!IMAGE_TYPES.has(file.mimetype) && !VIDEO_TYPES.has(file.mimetype)) {
      callback(
        new BadRequestException(
          'Use a JPG, PNG or WEBP photo, or an MP4, WEBM or MOV video.',
        ),
        false,
      );
      return;
    }
    callback(null, true);
  },
};
