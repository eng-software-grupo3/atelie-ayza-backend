import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { AdminGuard, JwtAuthGuard } from '../auth/auth.guards.js';
import { PedidoGestaoQueryDto } from './dto/pedidos.dto.js';
import { PedidosAdminController } from './pedidos-admin.controller.js';

describe('PedidosAdminController', () => {
  const service = {
    listarGestao: vi.fn(),
    obterDetalheGestao: vi.fn(),
    aceitarPedido: vi.fn(),
    recusarPedido: vi.fn(),
    avancarPedido: vi.fn(),
    concluirPedido: vi.fn(),
    cancelarPedido: vi.fn(),
  };
  const controller = new PedidosAdminController(service as never);

  it('delega a listagem com status e paginacao', async () => {
    const pagina = {
      dados: [],
      pagina: 2,
      limite: 5,
      total: 0,
      total_paginas: 0,
    };
    const query = new PedidoGestaoQueryDto();
    query.status = 'em_analise';
    query.pagina = 2;
    query.limite = 5;
    query.ordem = 'DESC';
    service.listarGestao.mockResolvedValue(pagina);

    await expect(controller.listar(query)).resolves.toBe(pagina);
    expect(service.listarGestao).toHaveBeenCalledWith(query);
  });

  it('delega o detalhe pelo id', async () => {
    const detalhe = { id: 'pedido-1' };
    service.obterDetalheGestao.mockResolvedValue(detalhe);

    await expect(controller.obterDetalhe('pedido-1')).resolves.toBe(detalhe);
    expect(service.obterDetalheGestao).toHaveBeenCalledWith('pedido-1');
  });

  it('delega o aceite sem dados financeiros', async () => {
    const acao = { id: 'pedido-1', status: 'esperando_1_pag' };
    service.aceitarPedido.mockResolvedValue(acao);

    await expect(controller.aceitar('pedido-1')).resolves.toBe(acao);
    expect(service.aceitarPedido).toHaveBeenCalledWith('pedido-1');
  });

  it('delega a recusa com motivo', async () => {
    const body = { motivo: 'Fora do prazo' };
    const acao = { id: 'pedido-1', status: 'recusado' };
    service.recusarPedido.mockResolvedValue(acao);

    await expect(controller.recusar('pedido-1', body)).resolves.toBe(acao);
    expect(service.recusarPedido).toHaveBeenCalledWith('pedido-1', body);
  });

  it('delega o avanço de status pelo id', async () => {
    const acao = { id: 'pedido-1', status: 'em_producao' };
    service.avancarPedido.mockResolvedValue(acao);

    await expect(controller.avancar('pedido-1')).resolves.toBe(acao);
    expect(service.avancarPedido).toHaveBeenCalledWith('pedido-1');
  });

  it('delega a conclusão pelo id', async () => {
    const acao = { id: 'pedido-1', status: 'concluido' };
    service.concluirPedido.mockResolvedValue(acao);

    await expect(controller.concluir('pedido-1')).resolves.toBe(acao);
    expect(service.concluirPedido).toHaveBeenCalledWith('pedido-1');
  });

  it('delega o cancelamento com motivo e confirmação', async () => {
    const body = { motivo: 'Solicitação da cliente', confirmado: true };
    const acao = {
      id: 'pedido-1',
      status: 'cancelado',
      mensagemWhatsApp: 'Pedido cancelado',
    };
    service.cancelarPedido.mockResolvedValue(acao);

    await expect(controller.cancelar('pedido-1', body)).resolves.toBe(acao);
    expect(service.cancelarPedido).toHaveBeenCalledWith('pedido-1', body);
  });

  it('exige JWT e AdminGuard', () => {
    const guards = Reflect.getMetadata(
      '__guards__',
      PedidosAdminController,
    ) as unknown[];
    expect(guards).toContain(JwtAuthGuard);
    expect(guards).toContain(AdminGuard);
  });

  it('bloqueia usuário autenticado que não seja administrador', () => {
    const guard = new AdminGuard();
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({ user: { id: 'cliente-1', isAdmin: false } }),
      }),
    };

    expect(() => guard.canActivate(context as never)).toThrow(
      ForbiddenException,
    );
  });
});
