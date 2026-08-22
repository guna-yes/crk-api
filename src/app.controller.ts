import { Controller, Get } from '@nestjs/common';

@Controller('health')
export class AppController {
  @Get()
  health(): { ok: boolean; service: string } {
    return { ok: true, service: 'CRK Furnitures API' };
  }
}
