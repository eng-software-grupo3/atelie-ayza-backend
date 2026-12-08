import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { AgendaService } from './agenda.service.js';

function setup() {
  const ocupado = { find: vi.fn(), upsert: vi.fn(), delete: vi.fn() };
  const queryBuilder = {
    select: vi.fn().mockReturnThis(),
    leftJoinAndSelect: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    andWhere: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    getRawMany: vi.fn().mockResolvedValue([]),
    getMany: vi.fn().mockResolvedValue([]),
  };
  const pedidos = { createQueryBuilder: vi.fn().mockReturnValue(queryBuilder) };
  const service = new AgendaService(ocupado as never, pedidos as never);
  return { service, ocupado, pedidos, queryBuilder };
}

describe('AgendaService', () => {
  describe('calendar', () => {
    it('classifica cada dia do mês', async () => {
      const { service, ocupado, queryBuilder } = setup();
      ocupado.find.mockResolvedValue([
        { data: '2026-11-20' },
        { data: '2026-11-25' },
      ]);
      queryBuilder.getRawMany.mockResolvedValue([
        { data_despacho: '2026-11-20' },
        { data_despacho: '2026-11-20' },
        { data_despacho: '2026-11-10' },
      ]);

      const result = await service.calendar('2026-11');
      const dia = (d: string) => result.dias.find((x) => x.data === d);

      expect(result.mes).toBe('2026-11');
      expect(result.dias).toHaveLength(30);
      expect(dia('2026-11-01')).toEqual({
        data: '2026-11-01',
        estado: 'disponivel',
        qtd_pedidos: 0,
      });
      expect(dia('2026-11-10')).toEqual({
        data: '2026-11-10',
        estado: 'com_entrega',
        qtd_pedidos: 1,
      });
      expect(dia('2026-11-20')).toEqual({
        data: '2026-11-20',
        estado: 'bloqueada',
        qtd_pedidos: 2,
      });
      expect(dia('2026-11-25')).toEqual({
        data: '2026-11-25',
        estado: 'bloqueada',
        qtd_pedidos: 0,
      });
      expect(queryBuilder.where).toHaveBeenCalledWith(
        'pedido.dataEntregaPrevista - pedido.prazoFreteDias BETWEEN :first AND :last',
        { first: '2026-11-01', last: '2026-11-30' },
      );
      expect(queryBuilder.select).toHaveBeenCalledWith(
        "to_char(pedido.dataEntregaPrevista - pedido.prazoFreteDias, 'YYYY-MM-DD')",
        'data_despacho',
      );
    });

    it('respeita ano bissexto', async () => {
      const { service, ocupado, queryBuilder } = setup();
      ocupado.find.mockResolvedValue([]);
      queryBuilder.getRawMany.mockResolvedValue([]);
      expect((await service.calendar('2028-02')).dias).toHaveLength(29);
      expect((await service.calendar('2027-02')).dias).toHaveLength(28);
    });

    it.each([undefined, '', '2026-13', '2026-1', '2026-11-01', 202611])(
      'rejeita mes inválido (%s)',
      async (mes) => {
        const { service } = setup();
        await expect(service.calendar(mes)).rejects.toBeInstanceOf(
          BadRequestException,
        );
      },
    );
  });

  describe('ordersOn', () => {
    it('devolve só os campos do contrato', async () => {
      const { service, pedidos, queryBuilder } = setup();
      queryBuilder.getMany.mockResolvedValue([
        {
          id: 'p1',
          numPedido: 12,
          dataEntregaPrevista: '2026-11-25',
          modalidadeFrete: 'sedex',
          cliente: {
            id: 'u1',
            nome: 'Ana',
            idGoogle: 'segredo',
            email: 'a@a.com',
          },
          status: 'em_producao',
          endereco: {
            id: 'e1',
            rua: 'Rua A',
            numero: '10',
            complemento: null,
            bairro: 'Centro',
            cidade: 'Campina Grande',
            estado: 'PB',
            cep: '58400000',
          },
        },
      ]);

      expect(await service.ordersOn('2026-11-20')).toEqual([
        {
          id: 'p1',
          num_pedido: 12,
          cliente: { id: 'u1', nome: 'Ana' },
          status: 'em_producao',
          data_despacho: '2026-11-20',
          data_entrega: '2026-11-25',
          entrega: {
            modalidade_frete: 'sedex',
            endereco: {
              rua: 'Rua A',
              numero: '10',
              complemento: null,
              bairro: 'Centro',
              cidade: 'Campina Grande',
              estado: 'PB',
              cep: '58400000',
            },
          },
        },
      ]);
      expect(pedidos.createQueryBuilder).toHaveBeenCalledWith('pedido');
      expect(queryBuilder.leftJoinAndSelect).toHaveBeenCalledWith(
        'pedido.cliente',
        'cliente',
      );
      expect(queryBuilder.leftJoinAndSelect).toHaveBeenCalledWith(
        'pedido.endereco',
        'endereco',
      );
      expect(queryBuilder.where).toHaveBeenCalledWith(
        'pedido.dataEntregaPrevista - pedido.prazoFreteDias = :data',
        { data: '2026-11-20' },
      );
      expect(queryBuilder.orderBy).toHaveBeenCalledWith(
        'pedido.numPedido',
        'ASC',
      );
    });

    it.each(['2026-02-30', '2026-13-01', '20-11-2026', '', undefined])(
      'rejeita data inválida (%s)',
      async (data) => {
        const { service } = setup();
        await expect(service.ordersOn(data)).rejects.toBeInstanceOf(
          BadRequestException,
        );
      },
    );
  });

  describe('setBlocked', () => {
    it('bloqueia com upsert', async () => {
      const { service, ocupado } = setup();
      const result = await service.setBlocked('2026-11-20', {
        bloqueada: true,
      });
      expect(ocupado.upsert).toHaveBeenCalledWith({ data: '2026-11-20' }, [
        'data',
      ]);
      expect(ocupado.delete).not.toHaveBeenCalled();
      expect(result).toEqual({ data: '2026-11-20', bloqueada: true });
    });

    it('libera apagando a linha', async () => {
      const { service, ocupado } = setup();
      const result = await service.setBlocked('2026-11-20', {
        bloqueada: false,
      });
      expect(ocupado.delete).toHaveBeenCalledWith({ data: '2026-11-20' });
      expect(ocupado.upsert).not.toHaveBeenCalled();
      expect(result).toEqual({ data: '2026-11-20', bloqueada: false });
    });

    it('rejeita bloqueada não booleano', async () => {
      const { service, ocupado } = setup();
      await expect(
        service.setBlocked('2026-11-20', { bloqueada: 'true' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(service.setBlocked('2026-11-20', {})).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(ocupado.upsert).not.toHaveBeenCalled();
    });

    it('rejeita data inválida', async () => {
      const { service } = setup();
      await expect(
        service.setBlocked('2026-02-30', { bloqueada: true }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });
});

describe('AgendaService: análise do valor limite', () => {
  it('gera os dias do primeiro ao último do mês, em ordem', async () => {
    const { service, ocupado } = setup();
    ocupado.find.mockResolvedValue([]);
    const { dias } = await service.calendar('2026-11');
    expect(dias[0].data).toBe('2026-11-01');
    expect(dias[29].data).toBe('2026-11-30');
  });

  it('rejeita mes com dígito sobrando', async () => {
    const { service } = setup();
    await expect(service.calendar('12026-11')).rejects.toThrow('mes inválido');
  });

  it.each(['12026-11-20', '2026-11-200'])(
    'rejeita data com dígito sobrando (%s)',
    async (data) => {
      const { service } = setup();
      await expect(service.ordersOn(data)).rejects.toThrow('data inválida');
    },
  );
});
