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
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { GalleryService } from './gallery.service';
import type { GalleryItem } from './gallery.entity';
import {
  CreateGalleryItemDto,
  ReorderGalleryDto,
  UpdateGalleryItemDto,
} from './dto/gallery.dto';
import { productImageMulterOptions } from '../products/product-image.multer';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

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

  @UseGuards(JwtAuthGuard)
  @Post()
  @UseInterceptors(FileInterceptor('image', productImageMulterOptions))
  create(
    @Body() dto: CreateGalleryItemDto,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<GalleryItem> {
    if (!file) throw new BadRequestException('An image file is required.');
    return this.gallery.create(dto, file.buffer, file.mimetype);
  }

  @UseGuards(JwtAuthGuard)
  @Post('reorder')
  reorder(@Body() dto: ReorderGalleryDto): Promise<GalleryItem[]> {
    return this.gallery.reorder(dto.ids);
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
