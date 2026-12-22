import {
  All,
  Controller,
  HttpStatus,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

const BILLCRAFT_PREFIX = /^\/api\/billcraft/;

/**
 * Authenticated reverse proxy for the Billcraft Worker API.
 * Keeps BILLCRAFT_API_KEY server-side instead of exposing it in crk-admin.
 */
@Controller('billcraft')
@UseGuards(JwtAuthGuard)
export class BillcraftController {
  constructor(private readonly config: ConfigService) {}

  @All()
  proxyRoot(@Req() req: Request, @Res() res: Response): Promise<void> {
    return this.forward(req, res);
  }

  @All('*path')
  proxyPath(@Req() req: Request, @Res() res: Response): Promise<void> {
    return this.forward(req, res);
  }

  private async forward(req: Request, res: Response): Promise<void> {
    const baseUrl = this.config
      .get<string>('BILLCRAFT_API_URL', '')
      .replace(/\/+$/, '');
    const apiKey = this.config.get<string>('BILLCRAFT_API_KEY', '');

    if (!baseUrl || !apiKey) {
      res.status(HttpStatus.SERVICE_UNAVAILABLE).json({
        error: {
          code: 'BILLCRAFT_NOT_CONFIGURED',
          message: 'Billcraft proxy is not configured on the server.',
        },
      });
      return;
    }

    const suffix = req.originalUrl.replace(BILLCRAFT_PREFIX, '');
    const targetUrl = `${baseUrl}${suffix}`;

    const headers: Record<string, string> = {
      Authorization: `Bearer ${apiKey}`,
      Accept: req.headers.accept ?? 'application/json',
    };

    const contentType = req.headers['content-type'];
    if (contentType) {
      headers['Content-Type'] = contentType;
    }

    const method = req.method.toUpperCase();
    const canHaveBody = method !== 'GET' && method !== 'HEAD';
    let body: string | undefined;
    if (canHaveBody && req.body !== undefined) {
      body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
    }

    try {
      const upstream = await fetch(targetUrl, { method, headers, body });
      const upstreamType = upstream.headers.get('content-type');
      if (upstreamType) {
        res.setHeader('Content-Type', upstreamType);
      }
      const payload = await upstream.text();
      res.status(upstream.status).send(payload);
    } catch {
      res.status(HttpStatus.BAD_GATEWAY).json({
        error: {
          code: 'BILLCRAFT_UPSTREAM_ERROR',
          message: 'Failed to reach Billcraft service.',
        },
      });
    }
  }
}
