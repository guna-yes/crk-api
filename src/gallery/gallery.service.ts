import { Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types, mongo } from 'mongoose';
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

const PUBLIC_PROJECTION =
  '-_id -imageData -imageMimeType -videoFileId -videoMimeType';

type StoredItem = Omit<GalleryItem, 'imageUrl' | 'videoUrl'>;

@Injectable()
export class GalleryService implements OnModuleInit {
  constructor(
    @InjectModel(GalleryItemSchemaClass.name)
    private readonly model: Model<GalleryItemDocument>,
    @InjectConnection() private readonly connection: Connection,
  ) {}

  private bucket(): mongo.GridFSBucket {
    return new mongo.GridFSBucket(this.connection.db!, {
      bucketName: 'gallery_videos',
    });
  }

  async onModuleInit(): Promise<void> {
    await this.model
      .updateMany({ section: { $exists: false } }, { section: 'work' })
      .exec();
  }

  private withUrl(item: StoredItem): GalleryItem {
    const isVideo = item.mediaType === 'video';
    return {
      ...item,
      mediaType: isVideo ? 'video' : 'image',
      imageUrl: isVideo ? '' : `/api/gallery/${item.id}/image`,
      videoUrl: isVideo ? `/api/gallery/${item.id}/video` : null,
    };
  }

  async findAll(section?: string): Promise<GalleryItem[]> {
    const items = await this.model
      .find(section ? { section } : {})
      .select(PUBLIC_PROJECTION)
      .sort({ section: 1, order: 1 })
      .lean<StoredItem[]>()
      .exec();
    return items.map((i) => this.withUrl(i));
  }

  async create(
    dto: CreateGalleryItemDto,
    file: { buffer: Buffer; mimetype: string },
  ): Promise<GalleryItem> {
    const section = dto.section ?? 'work';
    const last = await this.model
      .findOne({ section })
      .sort({ order: -1 })
      .exec();
    const id = `g_${randomUUID()}`;
    const item: StoredItem = {
      id,
      title: dto.title ?? '',
      caption: dto.caption ?? '',
      order: (last?.order ?? -1) + 1,
      section,
      mediaType: file.mimetype.startsWith('video/') ? 'video' : 'image',
    };
    if (item.mediaType === 'video') {
      const videoFileId = await this.storeVideo(id, file);
      await this.model.create({
        ...item,
        videoFileId,
        videoMimeType: file.mimetype,
      });
    } else {
      await this.model.create({
        ...item,
        imageData: file.buffer,
        imageMimeType: file.mimetype,
      });
    }
    return this.withUrl(item);
  }

  private storeVideo(
    id: string,
    file: { buffer: Buffer; mimetype: string },
  ): Promise<Types.ObjectId> {
    return new Promise((resolve, reject) => {
      const stream = this.bucket().openUploadStream(id);
      stream.on('error', reject);
      stream.on('finish', () => resolve(stream.id as Types.ObjectId));
      stream.end(file.buffer);
    });
  }

  async update(id: string, dto: UpdateGalleryItemDto): Promise<GalleryItem> {
    const updated = await this.model
      .findOneAndUpdate({ id }, dto, { new: true })
      .select(PUBLIC_PROJECTION)
      .lean<StoredItem>()
      .exec();
    if (!updated) throw new NotFoundException(`Gallery item ${id} not found`);
    return this.withUrl(updated);
  }

  async remove(id: string): Promise<void> {
    const item = await this.model.findOne({ id }).select('videoFileId').exec();
    if (!item) throw new NotFoundException(`Gallery item ${id} not found`);
    if (item.videoFileId) {
      await this.bucket()
        .delete(item.videoFileId)
        .catch(() => undefined);
    }
    await this.model.deleteOne({ id }).exec();
  }

  /** Looks up a stored video so the controller can stream it (with ranges). */
  async getVideo(id: string): Promise<{
    fileId: Types.ObjectId;
    length: number;
    mimeType: string;
    bucket: mongo.GridFSBucket;
  } | null> {
    const item = await this.model
      .findOne({ id })
      .select('videoFileId videoMimeType')
      .exec();
    if (!item?.videoFileId) return null;
    const bucket = this.bucket();
    const [file] = await bucket.find({ _id: item.videoFileId }).toArray();
    if (!file) return null;
    return {
      fileId: item.videoFileId,
      length: file.length,
      mimeType: item.videoMimeType ?? 'video/mp4',
      bucket,
    };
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
    if (!item?.imageData || !item.imageMimeType) return null;
    return { data: item.imageData, mimeType: item.imageMimeType };
  }
}
