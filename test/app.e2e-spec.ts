import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { Server } from 'node:http';
import { SaudeController } from '../src/saude.controller';
import { DataSource } from 'typeorm';

describe('Saúde (e2e)', () => {
  let app: INestApplication;
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [SaudeController],
      providers: [
        {
          provide: DataSource,
          useValue: { query: jest.fn().mockResolvedValue([{ one: 1 }]) },
        },
      ],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();
  });
  afterAll(async () => app.close());
  it('GET /api/v1/saude', async () => {
    await request(app.getHttpServer() as Server)
      .get('/api/v1/saude')
      .expect(200, { estado: 'ok', baseDados: 'ok' });
  });
});
