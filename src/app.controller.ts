import { Controller, Get } from '@nestjs/common';

// Combined with app.setGlobalPrefix('api') in main.ts, this handles GET /api/health.
@Controller('health')
export class AppController {
  @Get()
  health(): { ok: boolean; service: string } {
    return { ok: true, service: 'CRK Furnitures API' };
  }
}
