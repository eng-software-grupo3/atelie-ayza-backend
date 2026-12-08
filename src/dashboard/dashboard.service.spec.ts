import { DashboardService } from './dashboard.service.js';
import { StatusPedido } from '../pedidos/entities/enums.js';
import { vi } from 'vitest';

describe('DashboardService', () => {
  const query = (raw: unknown[] = []) => {
    const builder: any = {
      select: vi.fn().mockReturnThis(),
      addSelect: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      groupBy: vi.fn().mockReturnThis(),
      leftJoin: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      addOrderBy: vi.fn().mockReturnThis(),
      getRawMany: vi.fn().mockResolvedValue(raw),
    };
    return builder;
  };

  it('returns zeroes, applies strict global stock thresholds and filters inactive items', async () => {
    const counts = query();
    const deliveries = query();
    const repo: any = {
      createQueryBuilder: vi
        .fn()
        .mockReturnValueOnce(counts)
        .mockReturnValueOnce(deliveries),
    };
    const service = new DashboardService(
      repo,
      {
        list: async () => [
          {
            id: 'below',
            nome: 'baixo',
            foto: '/f',
            quantidade: 2,
            desabilitado: false,
          },
          {
            id: 'equal',
            nome: 'igual',
            foto: '/f',
            quantidade: 3,
            desabilitado: false,
          },
          {
            id: 'disabled',
            nome: 'inativo',
            foto: '/f',
            quantidade: 1,
            desabilitado: true,
          },
        ],
      } as any,
      {
        list: async () => [
          {
            id: 'unit-below',
            nome: 'abaixo',
            foto: '/a',
            quantidade: 4,
            desabilitado: false,
          },
          {
            id: 'unit-equal',
            nome: 'igual',
            foto: '/a',
            quantidade: 5,
            desabilitado: false,
          },
        ],
      } as any,
      { get: () => undefined } as any,
    );

    const result = await service.resumo();
    expect(result.pedidosPorStatus).toEqual({
      em_analise: 0,
      esperando_1_pag: 0,
      em_producao: 0,
      esperando_2_pag: 0,
      enviado: 0,
      concluido: 0,
    });
    expect(result.estoqueBaixo.map(({ id }) => id)).toEqual([
      'below',
      'unit-below',
    ]);
    expect(counts.groupBy).toHaveBeenCalledWith('pedido.status');
    expect(counts.where).toHaveBeenCalledWith(
      'pedido.status IN (:...statuses)',
      { statuses: expect.arrayContaining([StatusPedido.EM_ANALISE]) },
    );
  });

  it('queries pending deliveries in the inclusive seven-day window, joins clients, orders and derives dispatch date', async () => {
    const counts = query([{ status: StatusPedido.EM_ANALISE, total: '2' }]);
    const deliveries = query([
      {
        id: 'p',
        numero_pedido: 10,
        nome_cliente: 'Ana',
        modalidade_frete: 'padrao',
        data_despacho: '2026-01-01',
        data_entrega: '2026-01-03',
      },
    ]);
    const repo: any = {
      createQueryBuilder: vi
        .fn()
        .mockReturnValueOnce(counts)
        .mockReturnValueOnce(deliveries),
    };
    const service = new DashboardService(
      repo,
      { list: async () => [] } as any,
      { list: async () => [] } as any,
      { get: () => undefined } as any,
    );
    const result = await service.resumo();
    expect(result.pedidosPorStatus.em_analise).toBe(2);
    expect(result.proximasEntregas[0].data_despacho).toBe('2026-01-01');
    expect(deliveries.leftJoin).toHaveBeenCalledWith(
      'pedido.cliente',
      'cliente',
    );
    expect(deliveries.where).toHaveBeenCalledWith(
      'pedido.dataEntregaPrevista BETWEEN CURRENT_DATE AND CURRENT_DATE + 6',
    );
    expect(deliveries.andWhere).toHaveBeenCalledWith(
      'pedido.status IN (:...statuses)',
      {
        statuses: [
          StatusPedido.EM_ANALISE,
          StatusPedido.ESPERANDO_1_PAG,
          StatusPedido.EM_PRODUCAO,
          StatusPedido.ESPERANDO_2_PAG,
        ],
      },
    );
    expect(deliveries.orderBy).toHaveBeenCalledWith(
      'pedido.dataEntregaPrevista',
      'ASC',
    );
    expect(deliveries.addOrderBy).toHaveBeenCalledWith(
      'pedido.numPedido',
      'ASC',
    );
    expect(deliveries.addSelect).toHaveBeenCalledWith(
      "to_char(pedido.dataEntregaPrevista, 'YYYY-MM-DD')",
      'data_entrega',
    );
    expect(deliveries.addSelect).toHaveBeenCalledWith(
      "to_char(pedido.dataEntregaPrevista - pedido.prazoFreteDias, 'YYYY-MM-DD')",
      'data_despacho',
    );
  });
});
