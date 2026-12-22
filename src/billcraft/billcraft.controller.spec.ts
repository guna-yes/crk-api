import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { BillcraftController } from './billcraft.controller';

function createMockResponse() {
  const res = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    setHeader(name: string, value: string) {
      this.headers[name] = value;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
    send(payload: unknown) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe('BillcraftController', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  async function createController(env: Record<string, string>) {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [BillcraftController],
      providers: [
        {
          provide: ConfigService,
          useValue: {
            get: (key: string, fallback = '') => env[key] ?? fallback,
          },
        },
      ],
    }).compile();

    return module.get<BillcraftController>(BillcraftController);
  }

  it('returns 503 when BILLCRAFT_API_URL or BILLCRAFT_API_KEY is missing', async () => {
    const controller = await createController({});
    const req = {
      method: 'GET',
      originalUrl: '/api/billcraft/config',
      headers: {},
    } as unknown as Request;
    const res = createMockResponse();

    await controller.proxyPath(req, res as unknown as Response);

    expect(res.statusCode).toBe(503);
    expect(res.body).toEqual({
      error: {
        code: 'BILLCRAFT_NOT_CONFIGURED',
        message: 'Billcraft proxy is not configured on the server.',
      },
    });
  });

  it('forwards method, subpath, query string, body, and Bearer API key', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      status: 201,
      headers: new Headers({ 'content-type': 'application/json' }),
      text: async () => '{"id":"q_1"}',
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const controller = await createController({
      BILLCRAFT_API_URL: 'https://billcraft.example.workers.dev/',
      BILLCRAFT_API_KEY: 'secret-key',
    });
    const req = {
      method: 'POST',
      originalUrl: '/api/billcraft/quotes?draft=true',
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer admin-jwt',
      },
      body: { customerName: 'CRK Client' },
    } as unknown as Request;
    const res = createMockResponse();

    await controller.proxyPath(req, res as unknown as Response);

    expect(fetchMock).toHaveBeenCalledWith(
      'https://billcraft.example.workers.dev/quotes?draft=true',
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer secret-key',
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: '{"customerName":"CRK Client"}',
      },
    );
    expect(res.statusCode).toBe(201);
    expect(res.headers['Content-Type']).toBe('application/json');
    expect(res.body).toBe('{"id":"q_1"}');
  });

  it('returns 502 when upstream fetch throws', async () => {
    global.fetch = jest
      .fn()
      .mockRejectedValue(new Error('network down')) as unknown as typeof fetch;

    const controller = await createController({
      BILLCRAFT_API_URL: 'https://billcraft.example.workers.dev',
      BILLCRAFT_API_KEY: 'secret-key',
    });
    const req = {
      method: 'GET',
      originalUrl: '/api/billcraft/items',
      headers: {},
    } as unknown as Request;
    const res = createMockResponse();

    await controller.proxyPath(req, res as unknown as Response);

    expect(res.statusCode).toBe(502);
  });
});
