import { describe, expect, it, vi } from 'vitest';
import { EstoqueService } from './estoque.service.js';
import { Tecido } from '../catalogo/entities/tecido.entity.js';
import { Adereco } from '../catalogo/entities/adereco.entity.js';
import {
  MovimentacaoEstoque,
  TipoMovimentacao,
} from './entities/movimentacao-estoque.entity.js';

describe('EstoqueService baixa por pedido', () => {
  it('calcula o consumo agregado de tecidos e aderecos', async () => {
    const tecido = { id: 'tecido-1', nome: 'Algodao', quantidadeM: 5 };
    const adereco = { id: 'adereco-1', nome: 'Laco', quantidade: 3 };
    const pedido = {
      id: 'pedido-1',
      conjuntos: [
        {
          tecido,
          pecaCima: {
            modelo: { metragemMediaM: 1.25 },
            adereco: [{ adereco }, { adereco }],
          },
          pecaBaixo: {
            modelo: { metragemMediaM: 0.75 },
            adereco: [{ adereco }],
          },
        },
      ],
    };
    const saved: Array<{ entidade: unknown; dados: unknown }> = [];
    const manager = {
      findOne: vi.fn(async (entidade: unknown) => {
        if (entidade === Tecido) return { ...tecido };
        if (entidade === Adereco) return { ...adereco };
        return null;
      }),
      save: vi.fn(async (entidade: unknown, dados: unknown) => {
        saved.push({ entidade, dados });
        return dados;
      }),
    };

    await new EstoqueService().baixarPedido(manager as never, pedido as never);

    expect(saved).toContainEqual({
      entidade: Tecido,
      dados: expect.objectContaining({ id: 'tecido-1', quantidadeM: 3 }),
    });
    expect(saved).toContainEqual({
      entidade: Adereco,
      dados: expect.objectContaining({ id: 'adereco-1', quantidade: 0 }),
    });
    expect(
      saved.filter((item) => item.entidade === MovimentacaoEstoque),
    ).toHaveLength(2);
  });

  it('permite que o estoque fique negativo apos o desconto', async () => {
    const tecido = { id: 'tecido-1', nome: 'Algodao', quantidadeM: 1 };
    const pedido = {
      id: 'pedido-1',
      conjuntos: [
        {
          tecido,
          pecaCima: { modelo: { metragemMediaM: 1.25 }, adereco: [] },
          pecaBaixo: { modelo: { metragemMediaM: 0.75 }, adereco: [] },
        },
      ],
    };
    const saved: Array<{ entidade: unknown; dados: unknown }> = [];
    const manager = {
      findOne: vi.fn(async (entidade: unknown) =>
        entidade === Tecido ? { ...tecido } : null,
      ),
      save: vi.fn(async (entidade: unknown, dados: unknown) => {
        saved.push({ entidade, dados });
        return dados;
      }),
    };

    await new EstoqueService().baixarPedido(manager as never, pedido as never);

    expect(saved).toContainEqual({
      entidade: Tecido,
      dados: expect.objectContaining({ quantidadeM: -1 }),
    });
  });
});

describe('EstoqueService devolução por pedido', () => {
  const pedido = { id: 'pedido-1' };

  it('reverte os valores gravados na baixa e registra a devolução de cada material', async () => {
    const tecido = { id: 'tecido-1' };
    const adereco = { id: 'adereco-1' };
    const baixas = [
      { tecido, adereco: null, quantidade: 1.37 },
      { tecido: null, adereco, quantidade: 3 },
    ];
    const manager = {
      find: vi.fn().mockResolvedValue(baixas),
      increment: vi.fn().mockResolvedValue({ affected: 1 }),
      insert: vi.fn(),
    };

    await new EstoqueService().devolverPedido(
      manager as never,
      pedido as never,
    );

    expect(manager.find).toHaveBeenCalledExactlyOnceWith(
      MovimentacaoEstoque,
      expect.objectContaining({
        where: {
          pedido: { id: pedido.id },
          tipo: TipoMovimentacao.BAIXA_PEDIDO,
        },
      }),
    );
    expect(manager.increment).toHaveBeenCalledTimes(2);
    expect(manager.increment).toHaveBeenNthCalledWith(
      1,
      Tecido,
      { id: tecido.id },
      'quantidadeM',
      1.37,
    );
    expect(manager.increment).toHaveBeenNthCalledWith(
      2,
      Adereco,
      { id: adereco.id },
      'quantidade',
      3,
    );
    expect(manager.insert.mock.calls).toEqual(
      baixas.map((baixa) => [
        MovimentacaoEstoque,
        {
          ...baixa,
          tipo: TipoMovimentacao.DEVOLUCAO_PEDIDO,
          pedido,
          observacao: null,
        },
      ]),
    );
  });

  it('preserva o estoque quando o pedido não tem baixa registrada', async () => {
    const manager = {
      find: vi.fn().mockResolvedValue([]),
      increment: vi.fn(),
      insert: vi.fn(),
    };

    await new EstoqueService().devolverPedido(
      manager as never,
      pedido as never,
    );

    expect(manager.increment).not.toHaveBeenCalled();
    expect(manager.insert).not.toHaveBeenCalled();
  });
});
