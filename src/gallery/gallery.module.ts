import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { GalleryController } from './gallery.controller';
import { GalleryService } from './gallery.service';
import {
  GalleryItemSchema,
  GalleryItemSchemaClass,
} from './schemas/gallery-item.schema';
import { AuthModule } from '../auth/auth.module';
import { R2Storage } from '../media/r2-storage';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: GalleryItemSchemaClass.name, schema: GalleryItemSchema },
    ]),
    AuthModule,
  ],
  controllers: [GalleryController],
  providers: [GalleryService, R2Storage],
})
export class GalleryModule {}
