import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type GalleryItemDocument = HydratedDocument<GalleryItemSchemaClass>;

@Schema({ versionKey: false })
export class GalleryItemSchemaClass {
  @Prop({ required: true, unique: true, index: true })
  id!: string;

  @Prop({ default: '' })
  title!: string;

  @Prop({ default: '' })
  caption!: string;

  @Prop({ default: 0 })
  order!: number;

  @Prop({ default: 'work', index: true })
  section!: string;

  @Prop({ default: 'image' })
  mediaType!: string;

  @Prop({ type: Buffer, default: null })
  imageData!: Buffer | null;

  @Prop({ type: String, default: null })
  imageMimeType!: string | null;

  @Prop({ type: Types.ObjectId, default: null })
  videoFileId!: Types.ObjectId | null;

  @Prop({ type: String, default: null })
  videoMimeType!: string | null;
}

export const GalleryItemSchema = SchemaFactory.createForClass(
  GalleryItemSchemaClass,
);
