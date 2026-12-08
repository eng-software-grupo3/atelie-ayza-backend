import 'reflect-metadata';
import { UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../auth/auth.service.js';
import { DashboardController } from './dashboard.controller.js';
import { DashboardService } from './dashboard.service.js';

describe('dashboard HTTP API', () => {
  let app: NestExpressApplication;
  const resumo = {
    pedidosPorStatus: {
      em_analise: 1,
      esperando_1_pag: 2,
      em_producao: 3,
      esperando_2_pag: 4,
      enviado: 5,
      concluido: 6,
    },
    estoqueBaixo: [
      {
        id: '7bcb11e2-2fa4-4fd0-a2df-c6f5ecb7b97d',
        tipo: 'tecido',
        nome: 'Linho',
        foto_url: null,
        quantidade_disponivel: 2,
        unidade_medida: 'metros',
      },
    ],
    proximasEntregas: [
      {
        id: '21864c57-fcf4-473a-93d2-c1880dbf091e',
        numero_pedido: 7,
        nome_cliente: 'Ana',
        modalidade_frete: 'PAC',
        data_despacho: '2026-12-02',
        data_entrega: '2026-12-05',
      },
    ],
  };

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      controllers: [DashboardController],
      providers: [
        {
          provide: DashboardService,
          useValue: { resumo: vi.fn(async () => resumo) },
        },
        {
          provide: AuthService,
          useValue: {
            userFromAccessToken: vi.fn(async (token?: string) => {
              if (!token) throw new UnauthorizedException();
              return { isAdmin: token === 'admin' };
            }),
          },
        },
      ],
    }).compile();
    app = module.createNestApplication<NestExpressApplication>();
    await app.init();
  });
  afterEach(async () => {
    await app.close();
  });

  it('requires admin access and returns the dashboard response blocks', async () => {
    await request(app.getHttpServer()).get('/api/gestao/dashboard').expect(401);
    await request(app.getHttpServer())
      .get('/api/gestao/dashboard')
      .set('Authorization', 'Bearer user')
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/gestao/dashboard')
      .set('Authorization', 'Bearer admin')
      .expect(200)
      .expect(({ body }) => {
        expect(Object.keys(body)).toEqual([
          'pedidosPorStatus',
          'estoqueBaixo',
          'proximasEntregas',
        ]);
        expect(body.estoqueBaixo[0]).toMatchObject({
          id: expect.any(String),
          tipo: 'tecido',
          quantidade_disponivel: expect.any(Number),
          unidade_medida: 'metros',
        });
        expect(body.proximasEntregas[0]).toMatchObject({
          id: expect.any(String),
          numero_pedido: expect.any(Number),
          nome_cliente: expect.any(String),
          data_entrega: expect.any(String),
        });
      });
  });
});
