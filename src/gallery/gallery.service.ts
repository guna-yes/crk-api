import { Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { randomUUID } from 'crypto';
import { GalleryItem } from './gallery.entity';
import {
  GalleryItemDocument,
  GalleryItemSchemaClass,
} from './schemas/gallery-item.schema';
import {
  CreateGalleryItemDto,
  UpdateGalleryItemDto,
} from './dto/gallery.dto';

const PUBLIC_PROJECTION = '-_id -imageData -imageMimeType';

@Injectable()
export class GalleryService implements OnModuleInit {
  constructor(
    @InjectModel(GalleryItemSchemaClass.name)
    private readonly model: Model<GalleryItemDocument>,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.model
      .updateMany({ section: { $exists: false } }, { section: 'work' })
      .exec();
  }

  private withUrl(
    item: Omit<GalleryItem, 'imageUrl'>,
  ): GalleryItem {
    return { ...item, imageUrl: `/api/gallery/${item.id}/image` };
  }

  async findAll(section?: string): Promise<GalleryItem[]> {
    const items = await this.model
      .find(section ? { section } : {})
      .select(PUBLIC_PROJECTION)
      .sort({ section: 1, order: 1 })
      .lean<Omit<GalleryItem, 'imageUrl'>[]>()
      .exec();
    return items.map((i) => this.withUrl(i));
  }

  async create(
    dto: CreateGalleryItemDto,
    imageData: Buffer,
    imageMimeType: string,
  ): Promise<GalleryItem> {
    const section = dto.section ?? 'work';
    const last = await this.model.findOne({ section }).sort({ order: -1 }).exec();
    const item = {
      id: `g_${randomUUID()}`,
      title: dto.title ?? '',
      caption: dto.caption ?? '',
      order: (last?.order ?? -1) + 1,
      section,
    };
    await this.model.create({ ...item, imageData, imageMimeType });
    return this.withUrl(item as Omit<GalleryItem, 'imageUrl'>);
  }

  async update(id: string, dto: UpdateGalleryItemDto): Promise<GalleryItem> {
    const updated = await this.model
      .findOneAndUpdate({ id }, dto, { new: true })
      .select(PUBLIC_PROJECTION)
      .lean<Omit<GalleryItem, 'imageUrl'>>()
      .exec();
    if (!updated) throw new NotFoundException(`Gallery item ${id} not found`);
    return this.withUrl(updated);
  }

  async remove(id: string): Promise<void> {
    const result = await this.model.deleteOne({ id }).exec();
    if (result.deletedCount === 0) {
      throw new NotFoundException(`Gallery item ${id} not found`);
    }
  }

  async reorder(ids: string[]): Promise<GalleryItem[]> {
    await Promise.all(
      ids.map((id, order) => this.model.updateOne({ id }, { order }).exec()),
    );
    return this.findAll();
  }

  async getImage(
    id: string,
  ): Promise<{ data: Buffer; mimeType: string } | null> {
    const item = await this.model
      .findOne({ id })
      .select('imageData imageMimeType')
      .exec();
    if (!item) return null;
    return { data: item.imageData, mimeType: item.imageMimeType };
  }
}
