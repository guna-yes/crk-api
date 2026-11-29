import { existsSync } from 'fs';
import { ConfigService } from '@nestjs/config';
import { createConnection, Model } from 'mongoose';
import {
  GalleryItemDocument,
  GalleryItemSchema,
  GalleryItemSchemaClass,
} from '../gallery/schemas/gallery-item.schema';
import { R2Storage } from '../media/r2-storage';

/**
 * Connects without booting the Nest app, so a script runs none of its startup
 * writes. Variables already in the shell win over those in .env.
 */
export async function openScriptContext() {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is not set.');
  const connection = await createConnection(uri, {
    autoIndex: false,
    autoCreate: false,
  }).asPromise();
  const model = connection.model(
    GalleryItemSchemaClass.name,
    GalleryItemSchema,
  ) as unknown as Model<GalleryItemDocument>;
  const storage = new R2Storage(new ConfigService());
  console.log(`Database: ${connection.name} on ${connection.host}`);
  return { connection, model, storage };
}
