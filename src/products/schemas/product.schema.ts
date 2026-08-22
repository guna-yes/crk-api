import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type ProductDocument = HydratedDocument<ProductSchemaClass>;

@Schema({ versionKey: false })
export class ProductSchemaClass {
  @Prop({ required: true, unique: true, index: true })
  id!: string;

  @Prop({ required: true })
  name!: string;

  @Prop({ required: true })
  category!: string;

  @Prop({ default: '' })
  wood!: string;

  @Prop({ default: '' })
  finish!: string;

  @Prop({ required: true })
  price!: number;

  @Prop({ default: 0 })
  stock!: number;

  @Prop({ default: 0 })
  deliveryDays!: number;

  @Prop({ default: '' })
  dimensions!: string;

  @Prop({ default: '' })
  description!: string;

  @Prop({ default: '#8b5a2b' })
  color!: string;

  @Prop({ default: false })
  featured!: boolean;

  @Prop({ type: String, default: null })
  imageUrl!: string | null;

  @Prop({ type: Buffer, default: null })
  imageData!: Buffer | null;

  @Prop({ type: String, default: null })
  imageMimeType!: string | null;
}

export const ProductSchema = SchemaFactory.createForClass(ProductSchemaClass);
