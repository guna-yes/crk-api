import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';

const REQUIRED_VARS = [
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET',
  'R2_PUBLIC_URL',
] as const;

/**
 * Cloudflare R2 through its S3 API. With no R2 variables set the app keeps
 * media in MongoDB; with only some of them set it refuses to start.
 */
@Injectable()
export class R2Storage {
  private readonly client: S3Client | null = null;
  readonly bucket: string = '';
  private readonly publicUrl: string = '';

  constructor(config: ConfigService) {
    const values = REQUIRED_VARS.map((name) =>
      (config.get<string>(name) ?? '').trim(),
    );
    const missing = REQUIRED_VARS.filter((_, i) => !values[i]);
    if (missing.length === REQUIRED_VARS.length) {
      new Logger(R2Storage.name).warn(
        'R2 is not configured; gallery media stays in MongoDB.',
      );
      return;
    }
    if (missing.length) {
      throw new Error(`Incomplete R2 settings, missing: ${missing.join(', ')}`);
    }
    const [accountId, accessKeyId, secretAccessKey, bucket, publicUrl] = values;
    this.bucket = bucket;
    this.publicUrl = publicUrl.replace(/\/+$/, '');
    this.client = new S3Client({
      region: 'auto',
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId, secretAccessKey },
      // R2 does not support the SDK's default extra checksums.
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
  }

  get enabled(): boolean {
    return this.client !== null;
  }

  url(key: string): string {
    return `${this.publicUrl}/${key}`;
  }

  async put(
    key: string,
    body: Buffer | string,
    contentType: string,
    cacheControl: string,
  ): Promise<void> {
    await this.requireClient().send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
        CacheControl: cacheControl,
      }),
    );
  }

  async get(key: string): Promise<Buffer> {
    const result = await this.requireClient().send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
    );
    return Buffer.from(await result.Body!.transformToByteArray());
  }

  async delete(key: string): Promise<void> {
    await this.requireClient().send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
    );
  }

  private requireClient(): S3Client {
    if (!this.client) throw new Error('R2 is not configured.');
    return this.client;
  }
}
