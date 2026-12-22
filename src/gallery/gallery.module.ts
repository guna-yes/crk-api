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

// Gallery feature module: exposes /api/gallery endpoints for storefront & admin.
@Module({
  imports: [
    // Registers the GalleryItem collection for GalleryService.
    MongooseModule.forFeature([
      { name: GalleryItemSchemaClass.name, schema: GalleryItemSchema },
    ]),
    // Imports AuthModule to make JwtAuthGuard available to GalleryController.
    AuthModule,
  ],
  controllers: [GalleryController],
  // R2Storage is registered as a provider here so GalleryService can inject it.
  providers: [GalleryService, R2Storage],
})
export class GalleryModule {}
