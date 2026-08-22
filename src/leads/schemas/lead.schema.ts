import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type LeadDocument = HydratedDocument<LeadSchemaClass>;

@Schema({ versionKey: false })
export class LeadSchemaClass {
  @Prop({ required: true, unique: true, index: true })
  id!: string;

  @Prop({ required: true })
  customerName!: string;

  @Prop({ required: true })
  phone!: string;

  @Prop({ required: true })
  productId!: string;

  @Prop({ default: '' })
  notes!: string;

  @Prop({ required: true })
  createdAt!: string;
}

export const LeadSchema = SchemaFactory.createForClass(LeadSchemaClass);
