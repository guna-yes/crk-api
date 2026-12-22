import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { GalleryService } from './gallery.service';
import type { GalleryItem } from './gallery.entity';
import {
  CreateGalleryItemDto,
  ReorderGalleryDto,
  UpdateGalleryItemDto,
} from './dto/gallery.dto';
import {
  IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  galleryMediaMulterOptions,
} from './gallery-media.multer';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

// Routes under /api/gallery: public GET endpoints for the storefront,
// and JWT-protected write endpoints for the admin panel.
@Controller('gallery')
export class GalleryController {
  constructor(private readonly gallery: GalleryService) {}

  @Get()
  findAll(@Query('section') section?: string): Promise<GalleryItem[]> {
    return this.gallery.findAll(section);
  }

  @Get(':id/image')
  async getImage(@Param('id') id: string, @Res() res: Response): Promise<void> {
    const image = await this.gallery.getImage(id);
    if (!image) throw new NotFoundException(`No image for ${id}`);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.type(image.mimeType).send(image.data);
  }

  @Get(':id/video')
  async getVideo(
    @Param('id') id: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const video = await this.gallery.getVideo(id);
    if (!video) throw new NotFoundException(`No video for ${id}`);
    const total = video.length;
    const match = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? '');
    let start = 0;
    let end = total - 1;
    if (match) {
      if (match[1]) start = parseInt(match[1], 10);
      if (match[2]) end = Math.min(parseInt(match[2], 10), total - 1);
      if (!match[1] && match[2]) {
        start = Math.max(total - parseInt(match[2], 10), 0);
        end = total - 1;
      }
      if (start > end || start >= total) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
    }
    res.setHeader('Content-Type', video.mimeType);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Length', String(end - start + 1));
    res.setHeader('Cache-Control', 'public, max-age=86400');
    video.bucket
      .openDownloadStream(video.fileId, { start, end: end + 1 })
      .on('error', () => res.end())
      .pipe(res);
  }

  // @UseGuards protects this route with JWT auth; FileInterceptor parses
  // multipart/form-data field 'image' into @UploadedFile() using Multer.
  @UseGuards(JwtAuthGuard)
  @Post()
  @UseInterceptors(FileInterceptor('image', galleryMediaMulterOptions))
  create(
    @Body() dto: CreateGalleryItemDto,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<GalleryItem> {
    if (!file) throw new BadRequestException('A photo or video is required.');
    if (IMAGE_TYPES.has(file.mimetype) && file.size > MAX_IMAGE_BYTES) {
      throw new BadRequestException('Photos must be under 15 MB.');
    }
    return this.gallery.create(dto, file);
  }

  @UseGuards(JwtAuthGuard)
  @Post('reorder')
  reorder(@Body() dto: ReorderGalleryDto): Promise<GalleryItem[]> {
    return this.gallery.reorder(dto.ids);
  }

  /** Rewrites gallery.json, for when publishing failed after a change. */
  @UseGuards(JwtAuthGuard)
  @Post('republish')
  async republish(): Promise<{ success: true }> {
    await this.gallery.republish();
    return { success: true };
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateGalleryItemDto,
  ): Promise<GalleryItem> {
    return this.gallery.update(id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ success: true }> {
    await this.gallery.remove(id);
    return { success: true };
  }
}
