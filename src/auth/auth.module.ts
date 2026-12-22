import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from './jwt.strategy';
import { JwtAuthGuard } from './jwt-auth.guard';
import {
  AdminUserSchema,
  AdminUserSchemaClass,
} from './schemas/admin-user.schema';

// Auth feature module: owns admin login, JWT signing/verification, and the JwtAuthGuard.
@Module({
  imports: [
    // Registers the AdminUser Mongoose collection so AuthService can @InjectModel() it.
    MongooseModule.forFeature([
      { name: AdminUserSchemaClass.name, schema: AdminUserSchema },
    ]),
    PassportModule,
    // Configures JwtService asynchronously using JWT_SECRET from ConfigService.
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET', 'dev-only-insecure-secret'),
        signOptions: { expiresIn: '7d' },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy, JwtAuthGuard],
  // Export JwtAuthGuard so other modules (e.g. GalleryModule) can protect their routes.
  exports: [JwtAuthGuard],
})
export class AuthModule {}
