import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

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

  @Prop({ type: Buffer, required: true })
  imageData!: Buffer;

  @Prop({ required: true })
  imageMimeType!: string;
}

export const GalleryItemSchema = SchemaFactory.createForClass(
  GalleryItemSchemaClass,
);
