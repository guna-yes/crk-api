import type { NextFunction, Request, Response } from 'express';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';

// Entry point of the NestJS application: creates the HTTP server, applies global
// middleware/pipes, and starts listening for requests.
async function bootstrap() {
  // NestFactory builds the DI container starting from the root AppModule.
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Allow browser requests from the storefront and admin frontends.
  app.enableCors({
    origin: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Accept', 'Authorization'],
  });

  // Prefix every controller route with /api (e.g. @Controller('gallery') -> /api/gallery).
  app.setGlobalPrefix('api');

  // Automatically validate incoming @Body() DTOs using class-validator decorators.
  // whitelist strips unknown fields; transform converts payloads to DTO class instances.
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  // Global Express middleware: disable caching on JSON API responses by default
  // (individual media endpoints override this with public cache headers).
  app.use('/api', (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  const port = process.env.PORT ?? 4000;
  await app.listen(port);
  console.log(`CRK Furnitures API running on http://127.0.0.1:${port}/api`);
}
void bootstrap();
