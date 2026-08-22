import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type AdminUserDocument = HydratedDocument<AdminUserSchemaClass>;

@Schema({ versionKey: false })
export class AdminUserSchemaClass {
  @Prop({ required: true, unique: true, index: true })
  username!: string;

  @Prop({ required: true })
  passwordHash!: string;
}

export const AdminUserSchema =
  SchemaFactory.createForClass(AdminUserSchemaClass);
