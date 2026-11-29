/**
 * Copies gallery media from MongoDB to R2. Safe to run again. The MongoDB
 * copies are kept. Do not edit the gallery in the admin while this runs.
 *   npm run gallery:migrate                 dry run, writes nothing
 *   npm run gallery:migrate -- --apply      copy, verify, publish gallery.json
 *   npm run gallery:migrate -- --rollback   serve migrated items from MongoDB
 */
import { createHash } from 'crypto';
import { mongo } from 'mongoose';
import {
  GalleryService,
  MEDIA_CACHE,
  mediaKeyFor,
} from '../gallery/gallery.service';
import { openScriptContext } from './script-context';

const sha256 = (data: Buffer) =>
  createHash('sha256').update(data).digest('hex');

async function main() {
  const apply = process.argv.includes('--apply');
  const rollback = process.argv.includes('--rollback');
  const { connection, model, storage } = await openScriptContext();
  try {
    if (!storage.enabled) throw new Error('Set the R2 variables first.');
    console.log(`Bucket: ${storage.bucket}`);
    // gallery.json links items that are not in R2 to this API address.
    if ((apply || rollback) && !process.env.RENDER_EXTERNAL_URL) {
      throw new Error(
        'Set RENDER_EXTERNAL_URL to the public API address (no /api).',
      );
    }
    const gallery = new GalleryService(model, connection, storage);

    if (rollback) {
      // Only items that still have a MongoDB copy can go back.
      const result = await model
        .updateMany(
          {
            mediaKey: { $ne: null },
            $or: [{ imageData: { $ne: null } }, { videoFileId: { $ne: null } }],
          },
          { mediaKey: null },
        )
        .exec();
      await gallery.publish();
      console.log(`Rolled back ${result.modifiedCount} items.`);
      return;
    }

    const pending = await model
      .find({ mediaKey: null })
      .select('id mediaType videoFileId videoMimeType')
      .exec();
    console.log(`${pending.length} items to migrate.`);
    const bucket = new mongo.GridFSBucket(connection.db!, {
      bucketName: 'gallery_videos',
    });
    let failed = 0;
    for (const item of pending) {
      try {
        let data: Buffer;
        let mimeType: string;
        if (item.mediaType === 'video') {
          if (!item.videoFileId) throw new Error('no video found');
          const chunks: Buffer[] = [];
          for await (const chunk of bucket.openDownloadStream(
            item.videoFileId,
          )) {
            chunks.push(chunk as Buffer);
          }
          data = Buffer.concat(chunks);
          mimeType = item.videoMimeType ?? 'video/mp4';
        } else {
          const image = await gallery.getImage(item.id);
          if (!image) throw new Error('no photo found');
          data = Buffer.from(image.data);
          mimeType = image.mimeType;
        }
        const key = mediaKeyFor(item.id, mimeType);
        console.log(`${item.id} -> ${key} (${data.length} bytes)`);
        if (!apply) continue;
        await storage.put(key, data, mimeType, MEDIA_CACHE);
        const copy = await storage.get(key);
        if (copy.length !== data.length || sha256(copy) !== sha256(data)) {
          throw new Error('copy in R2 does not match the original');
        }
        await model.updateOne({ id: item.id }, { mediaKey: key }).exec();
      } catch (error) {
        failed += 1;
        console.error(`${item.id}: FAILED, ${String(error)}`);
      }
    }
    if (failed) {
      process.exitCode = 1;
      console.error(`${failed} items failed.`);
    }
    if (!apply) {
      console.log('Dry run only. Nothing was written.');
      return;
    }
    await gallery.publish();
    console.log('gallery.json published.');
  } finally {
    await connection.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
