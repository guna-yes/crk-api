import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { AppController } from './app.controller';
import { ProductsModule } from './products/products.module';
import { LeadsModule } from './leads/leads.module';
import { AuthModule } from './auth/auth.module';
import { GalleryModule } from './gallery/gallery.module';
import { BillcraftModule } from './billcraft/billcraft.module';

// Root NestJS module: wires together global configuration, the MongoDB connection,
// and each domain feature module (Auth, Products, Leads, Gallery).
@Module({
  imports: [
    // Loads .env into ConfigService and makes it available across all modules without re-importing.
    // ENV_FILE picks the settings file (`npm run prod` uses .env_prod). Render sets real env vars.
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: process.env.ENV_FILE ?? '.env',
    }),
    // Async setup lets us inject ConfigService so MONGODB_URI is read after env loading.
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri: config.get<string>(
          'MONGODB_URI',
          'mongodb://127.0.0.1:27017/crk-furnitures',
        ),
      }),
    }),
    // Feature modules encapsulate their own controllers, services, and Mongoose schemas.
    AuthModule,
    ProductsModule,
    LeadsModule,
    GalleryModule,
    BillcraftModule,
  ],
  controllers: [AppController],
  providers: [],
})
export class AppModule {}
