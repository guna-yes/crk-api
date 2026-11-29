import {
  BadGatewayException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types, mongo } from 'mongoose';
import { randomUUID } from 'crypto';
import { GalleryItem } from './gallery.entity';
import {
  GalleryItemDocument,
  GalleryItemSchemaClass,
} from './schemas/gallery-item.schema';
import { CreateGalleryItemDto, UpdateGalleryItemDto } from './dto/gallery.dto';
import { R2Storage } from '../media/r2-storage';

// mediaKey is not excluded: withUrl() needs it, then drops it from the response.
const PUBLIC_PROJECTION =
  '-_id -imageData -imageMimeType -videoFileId -videoMimeType';

export const GALLERY_JSON_KEY = 'gallery.json';
const GALLERY_JSON_CACHE = 'public, max-age=60';
export const MEDIA_CACHE = 'public, max-age=86400';

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
};

export function mediaKeyFor(id: string, mimeType: string): string {
  return `media/${id}.${EXTENSIONS[mimeType] ?? 'bin'}`;
}

type StoredItem = Omit<GalleryItem, 'imageUrl' | 'videoUrl'> & {
  mediaKey?: string | null;
};

function absoluteUrl(url: string, origin: string): string {
  return url.startsWith('/') ? `${origin}${url}` : url;
}

@Injectable()
export class GalleryService implements OnModuleInit {
  private readonly logger = new Logger(GalleryService.name);
  private publishQueue: Promise<void> = Promise.resolve();

  constructor(
    @InjectModel(GalleryItemSchemaClass.name)
    private readonly model: Model<GalleryItemDocument>,
    @InjectConnection() private readonly connection: Connection,
    private readonly storage: R2Storage,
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
    const { mediaKey, ...fields } = item;
    const isVideo = item.mediaType === 'video';
    const r2Url =
      mediaKey && this.storage.enabled ? this.storage.url(mediaKey) : null;
    const path = `/api/gallery/${item.id}/${isVideo ? 'video' : 'image'}`;
    const url = r2Url ?? path;
    return {
      ...fields,
      mediaType: isVideo ? 'video' : 'image',
      imageUrl: isVideo ? '' : url,
      videoUrl: isVideo ? url : null,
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
    if (this.storage.enabled) {
      item.mediaKey = await this.createInR2(item, file);
    } else if (item.mediaType === 'video') {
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
    await this.publishAfterChange();
    return this.withUrl(item);
  }

  private async createInR2(
    item: StoredItem,
    file: { buffer: Buffer; mimetype: string },
  ): Promise<string> {
    const mediaKey = mediaKeyFor(item.id, file.mimetype);
    await this.storage.put(mediaKey, file.buffer, file.mimetype, MEDIA_CACHE);
    const mimeField =
      item.mediaType === 'video' ? 'videoMimeType' : 'imageMimeType';
    try {
      await this.model.create({
        ...item,
        mediaKey,
        [mimeField]: file.mimetype,
      });
    } catch (error) {
      await this.deleteObject(mediaKey);
      throw error;
    }
    return mediaKey;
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
    await this.publishAfterChange();
    return this.withUrl(updated);
  }

  async remove(id: string): Promise<void> {
    const item = await this.model
      .findOne({ id })
      .select('videoFileId mediaKey')
      .exec();
    if (!item) throw new NotFoundException(`Gallery item ${id} not found`);
    if (item.videoFileId) {
      await this.bucket()
        .delete(item.videoFileId)
        .catch(() => undefined);
    }
    await this.model.deleteOne({ id }).exec();
    // Publish before deleting the object, so the live gallery.json never
    // points at a missing file. If publishing fails the object is kept.
    await this.publishAfterChange();
    if (item.mediaKey && this.storage.enabled) {
      await this.deleteObject(item.mediaKey);
    }
  }

  private async deleteObject(key: string): Promise<void> {
    await this.storage
      .delete(key)
      .catch((error: unknown) =>
        this.logger.error(`Could not delete ${key} from R2: ${String(error)}`),
      );
  }

  /**
   * Writes gallery.json to R2. Calls run one at a time and each reads the
   * database when its turn comes, so an older list never overwrites a newer one.
   */
  publish(): Promise<void> {
    const run = this.publishQueue.then(async () => {
      const origin =
        process.env.RENDER_EXTERNAL_URL ??
        `http://127.0.0.1:${process.env.PORT ?? 4000}`;
      // Items not yet in R2 must be absolute too: the file is on another host.
      const items = (await this.findAll()).map((item) => ({
        ...item,
        imageUrl: absoluteUrl(item.imageUrl, origin),
        videoUrl: item.videoUrl && absoluteUrl(item.videoUrl, origin),
      }));
      await this.storage.put(
        GALLERY_JSON_KEY,
        JSON.stringify(items),
        'application/json; charset=utf-8',
        GALLERY_JSON_CACHE,
      );
    });
    this.publishQueue = run.catch(() => undefined);
    return run;
  }

  async republish(): Promise<void> {
    if (!this.storage.enabled) {
      throw new ServiceUnavailableException('R2 is not configured.');
    }
    await this.publishAfterChange();
  }

  private async publishAfterChange(): Promise<void> {
    if (!this.storage.enabled) return;
    try {
      await this.publish();
    } catch (error) {
      this.logger.error(`Publishing gallery.json failed: ${String(error)}`);
      throw new BadGatewayException(
        'The change was saved, but the website was not updated.',
      );
    }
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
    await this.publishAfterChange();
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
