/**
 * Read-only backup of gallery records and media.
 *   npm run gallery:backup -- <new folder outside the repo>
 */
import { createHash } from 'crypto';
import { mkdir, readFile, writeFile } from 'fs/promises';
import { join } from 'path';
import { mongo } from 'mongoose';
import { GalleryService, mediaKeyFor } from '../gallery/gallery.service';
import { openScriptContext } from './script-context';

const sha256 = (data: Buffer) =>
  createHash('sha256').update(data).digest('hex');

async function main() {
  const target = process.argv[2];
  if (!target) throw new Error('Give a folder for the backup.');
  await mkdir(join(target, 'media'), { recursive: true });
  const { connection, model, storage } = await openScriptContext();
  try {
    const gallery = new GalleryService(model, connection, storage);
    const bucket = new mongo.GridFSBucket(connection.db!, {
      bucketName: 'gallery_videos',
    });
    const records = await model.find().select('-imageData').lean().exec();
    const manifest: {
      id: string;
      file: string;
      size: number;
      sha256: string;
    }[] = [];
    for (const record of records) {
      const isVideo = record.mediaType === 'video';
      let data: Buffer;
      let mimeType: string;
      if (isVideo && record.videoFileId) {
        const chunks: Buffer[] = [];
        for await (const chunk of bucket.openDownloadStream(
          record.videoFileId,
        )) {
          chunks.push(chunk as Buffer);
        }
        data = Buffer.concat(chunks);
        mimeType = record.videoMimeType ?? 'video/mp4';
        const [stored] = await bucket
          .find({ _id: record.videoFileId })
          .toArray();
        if (stored?.length !== data.length) {
          throw new Error(`${record.id}: video is incomplete.`);
        }
      } else {
        const image = isVideo ? null : await gallery.getImage(record.id);
        if (!image) {
          if (!record.mediaKey)
            throw new Error(`${record.id}: no media found.`);
          console.log(`${record.id}: media is only in R2, record saved`);
          continue;
        }
        data = Buffer.from(image.data);
        mimeType = image.mimeType;
      }
      const file = mediaKeyFor(record.id, mimeType);
      await writeFile(join(target, file), data);
      if (sha256(await readFile(join(target, file))) !== sha256(data)) {
        throw new Error(`${record.id}: file on disk does not match.`);
      }
      manifest.push({
        id: record.id,
        file,
        size: data.length,
        sha256: sha256(data),
      });
    }
    await writeFile(
      join(target, 'records.json'),
      JSON.stringify(records, null, 2),
    );
    await writeFile(
      join(target, 'manifest.json'),
      JSON.stringify(manifest, null, 2),
    );
    console.log(
      `Backed up ${records.length} records and ${manifest.length} media files (all verified) to ${target}`,
    );
  } finally {
    await connection.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
