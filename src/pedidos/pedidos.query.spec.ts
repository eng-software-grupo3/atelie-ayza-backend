import {
  BadRequestException,
  NotFoundException,
  ValidationPipe,
  ConflictException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { StatusPedido } from './entities/enums.js';
import { HistoricoStatus } from './entities/historico-status.entity.js';
import { Pedido } from './entities/pedido.entity.js';
import { PedidoGestaoQueryDto } from './dto/pedidos.dto.js';
import { PedidosService } from './pedidos.service.js';

const cliente = { id: 'cliente-1' };
const queryValidationPipe = new ValidationPipe({ transform: true });

async function transformarQuery(
  query: Record<string, string> = {},
): Promise<PedidoGestaoQueryDto> {
  return queryValidationPipe.transform(query, {
    type: 'query',
    metatype: PedidoGestaoQueryDto,
    data: '',
  });
}

function serviceWithRepository(
  repository: {
    find: ReturnType<typeof vi.fn>;
    findOne: ReturnType<typeof vi.fn>;
    findAndCount?: ReturnType<typeof vi.fn>;
  },
  options: { estoque?: unknown; manager?: unknown } = {},
) {
  const manager = options.manager ?? {};
  const dataSource = {
    getRepository: vi.fn(() => repository),
    transaction: vi.fn(async (callback: (tx: unknown) => unknown) =>
      callback(manager),
    ),
  };
  return {
    service: new PedidosService(
      dataSource as never,
      {} as never,
      {} as never,
      {} as never,
      options.estoque as never,
      {} as never,
    ),
    dataSource,
  };
}

describe('PedidosService consultas do cliente', () => {
  it('lista apenas os pedidos do cliente, ordenados do mais recente, incluindo dados dos cards', async () => {
    const dataPedido = new Date('2026-11-20T12:00:00.000Z');
    const pedidos = [
      {
        id: 'pedido-1',
        numPedido: 42,
        status: 'recusado',
        dataPedido,
        dataEntregaPrevista: '2026-12-01',
        precoFinal: 120,
        precoFrete: 20,
        modalidadeFrete: 'padrao',
        valorParcela1: null,
        valorParcela2: null,
        motivoRecusaCancelamento: 'Fora do prazo',
      },
    ];
    const repository = {
      find: vi.fn().mockResolvedValue(pedidos),
      findOne: vi.fn(),
    };
    const { service } = serviceWithRepository(repository);

    await expect(service.listar(cliente as never)).resolves.toEqual([
      {
        id: 'pedido-1',
        num_pedido: 42,
        status: 'recusado',
        data_pedido: dataPedido,
        data_entrega_prevista: '2026-12-01',
        preco_final: 120,
        preco_frete: 20,
        modalidade_frete: 'padrao',
        valor_parcela_1: null,
        valor_parcela_2: null,
        motivo_recusa_cancelamento: 'Fora do prazo',
      },
    ]);
    expect(repository.find).toHaveBeenCalledWith({
      where: { cliente: { id: cliente.id } },
      order: { dataPedido: 'DESC', numPedido: 'DESC' },
    });
  });

  it('carrega e mapeia o detalhe e ordena o histórico cronologicamente', async () => {
    const maisAntigo = new Date('2026-11-19T12:00:00.000Z');
    const maisNovo = new Date('2026-11-20T12:00:00.000Z');
    const pedido = {
      id: 'pedido-1',
      numPedido: 42,
      status: 'em_producao',
      dataPedido: maisNovo,
      dataEntregaPrevista: '2026-12-01',
      precoFinal: 120,
      precoFrete: 20,
      modalidadeFrete: 'padrao',
      prazoFreteDias: 3,
      valorParcela1: 60,
      valorParcela2: 60,
      motivoRecusaCancelamento: null,
      endereco: {
        rua: 'Rua A',
        numero: '10',
        complemento: null,
        bairro: 'Centro',
        cidade: 'Campina Grande',
        estado: 'PB',
        cep: '58400000',
      },
      conjuntos: [
        {
          id: 'conjunto-1',
          tecido: { id: 'tecido-1', nome: 'Algodão' },
          preco: 100,
          observacao: 'Ajustar manga',
          fotoCliente: null,
          pecaCima: {
            id: 'peca-1',
            tamanho: 'M',
            modelo: { id: 'modelo-1', nome: 'Blusa', parte: 'CIMA' },
            adereco: [
              {
                adereco: { id: 'adereco-1', nome: 'Laço' },
                coordenadaX: '0.2500',
                coordenadaY: '0.5000',
              },
            ],
          },
          pecaBaixo: {
            id: 'peca-2',
            tamanho: 'P',
            modelo: { id: 'modelo-2', nome: 'Saia', parte: 'BAIXO' },
            adereco: [],
          },
        },
      ],
      historico: [
        { status: 'em_producao', dataMudanca: maisNovo, motivo: null },
        { status: 'em_analise', dataMudanca: maisAntigo, motivo: null },
      ],
    };
    const repository = {
      find: vi.fn(),
      findOne: vi.fn().mockResolvedValue(pedido),
    };
    const { service } = serviceWithRepository(repository);

    await expect(
      service.obterDetalhe(cliente as never, 'pedido-1'),
    ).resolves.toMatchObject({
      id: 'pedido-1',
      valor_parcela_1: 60,
      valor_parcela_2: 60,
      endereco: { rua: 'Rua A', cep: '58400000' },
      conjuntos: [
        {
          id: 'conjunto-1',
          tecido: 'Algodão',
          observacao: 'Ajustar manga',
          cima: {
            id_modelo: 'modelo-1',
            modelo: 'Blusa',
            aderecos: [
              {
                id_adereco: 'adereco-1',
                nome: 'Laço',
                coordenada_x: 0.25,
                coordenada_y: 0.5,
              },
            ],
          },
          baixo: { id_modelo: 'modelo-2', modelo: 'Saia', aderecos: [] },
        },
      ],
      historico: [
        { status: 'em_analise', data_mudanca: maisAntigo },
        { status: 'em_producao', data_mudanca: maisNovo },
      ],
    });
    expect(repository.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'pedido-1', cliente: { id: cliente.id } },
        relations: expect.objectContaining({
          conjuntos: expect.any(Object),
          endereco: true,
          historico: true,
        }),
      }),
    );
  });

  it('retorna 404 se não existir pedido pertencente ao cliente', async () => {
    const repository = {
      find: vi.fn(),
      findOne: vi.fn().mockResolvedValue(null),
    };
    const { service } = serviceWithRepository(repository);

    await expect(
      service.obterDetalhe(cliente as never, 'pedido-de-outra-cliente'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(repository.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'pedido-de-outra-cliente', cliente: { id: cliente.id } },
      }),
    );
  });

  it('lista pedidos da gestao com filtro de status e paginacao', async () => {
    const pedido = {
      id: 'pedido-1',
      numPedido: 42,
      status: 'em_analise',
      dataPedido: new Date('2026-11-20T12:00:00.000Z'),
      dataEntregaPrevista: '2026-12-01',
      precoEstimado: 100,
      precoFinal: null,
      cliente: {
        id: 'cliente-1',
        nome: 'Ana',
        email: 'ana@example.com',
        fotoUrl: null,
      },
    };
    const repository = {
      find: vi.fn(),
      findOne: vi.fn(),
      findAndCount: vi.fn().mockResolvedValue([[pedido], 1]),
    };
    const { service } = serviceWithRepository(repository);

    const query = await transformarQuery({
      status: 'em_analise',
      pagina: '2',
      limite: '5',
      ordem: 'desc',
    });

    await expect(service.listarGestao(query)).resolves.toMatchObject({
      dados: [
        {
          id: 'pedido-1',
          num_pedido: 42,
          status: 'em_analise',
          cliente: { nome: 'Ana', email: 'ana@example.com' },
        },
      ],
      pagina: 2,
      limite: 5,
      total: 1,
      total_paginas: 1,
    });
    expect(repository.findAndCount).toHaveBeenCalledWith({
      where: { status: 'em_analise' },
      relations: { cliente: true },
      order: { dataPedido: 'DESC', numPedido: 'DESC' },
      skip: 5,
      take: 5,
    });
  });

  it('rejeita status, pagina, limite e ordem invalidos na gestao', async () => {
    await expect(
      transformarQuery({ status: 'inventado' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(transformarQuery({ pagina: '0' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(transformarQuery({ pagina: '1.5' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(transformarQuery({ limite: '101' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      transformarQuery({ ordem: 'horizontal' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('aplica valores padrão aos filtros de gestão ausentes ou vazios', async () => {
    await expect(transformarQuery()).resolves.toMatchObject({
      pagina: 1,
      limite: 10,
      ordem: 'DESC',
      status: undefined,
    });
    await expect(
      transformarQuery({
        status: '',
        pagina: '',
        limite: '',
        ordem: '',
      }),
    ).resolves.toMatchObject({
      pagina: 1,
      limite: 10,
      ordem: 'DESC',
      status: undefined,
    });
  });

  it('retorna estado vazio sem itens na gestao', async () => {
    const repository = {
      find: vi.fn(),
      findOne: vi.fn(),
      findAndCount: vi.fn().mockResolvedValue([[], 0]),
    };
    const { service } = serviceWithRepository(repository);

    const query = await transformarQuery({ status: 'todos' });

    await expect(service.listarGestao(query)).resolves.toEqual({
      dados: [],
      pagina: 1,
      limite: 10,
      total: 0,
      total_paginas: 0,
    });
  });

  it('retorna 404 ao consultar detalhe administrativo inexistente', async () => {
    const repository = {
      find: vi.fn(),
      findOne: vi.fn().mockResolvedValue(null),
      findAndCount: vi.fn(),
    };
    const { service } = serviceWithRepository(repository);

    await expect(
      service.obterDetalheGestao('pedido-inexistente'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('mapeia o detalhe administrativo completo, incluindo aderecos e historico', async () => {
    const antiga = new Date('2026-11-19T12:00:00.000Z');
    const atual = new Date('2026-11-20T12:00:00.000Z');
    const pedido = {
      id: 'pedido-1',
      numPedido: 42,
      status: 'em_producao',
      dataPedido: atual,
      dataEntregaPrevista: '2026-12-01',
      precoEstimado: 100,
      precoFinal: 120,
      precoFrete: 20,
      modalidadeFrete: 'sedex',
      prazoFreteDias: 3,
      telefone: '83999990000',
      motivoRecusaCancelamento: null,
      cliente: {
        id: 'cliente-1',
        nome: 'Ana',
        email: 'ana@example.com',
        fotoUrl: 'https://example.com/ana.jpg',
      },
      endereco: {
        rua: 'Rua A',
        numero: '10',
        complemento: null,
        bairro: 'Centro',
        cidade: 'Campina Grande',
        estado: 'PB',
        cep: '58400000',
      },
      conjuntos: [
        {
          id: 'conjunto-1',
          tecido: {
            id: 'tecido-1',
            nome: 'Algodao',
            foto: 'https://example.com/tecido.jpg',
            larguraCm: 140,
          },
          preco: 100,
          observacao: 'Ajustar manga',
          fotoCliente: null,
          pecaCima: {
            id: 'peca-1',
            tamanho: 'M',
            modelo: {
              id: 'modelo-1',
              nome: 'Blusa',
              parte: 'CIMA',
              svgUrl: 'https://example.com/blusa.svg',
            },
            adereco: [
              {
                adereco: {
                  id: 'adereco-1',
                  nome: 'Laco',
                  foto: 'https://example.com/laco.jpg',
                },
                coordenadaX: '0.2500',
                coordenadaY: '0.5000',
              },
            ],
          },
          pecaBaixo: {
            id: 'peca-2',
            tamanho: 'P',
            modelo: {
              id: 'modelo-2',
              nome: 'Saia',
              parte: 'BAIXO',
              svgUrl: 'https://example.com/saia.svg',
            },
            adereco: [],
          },
        },
      ],
      historico: [
        { status: 'em_producao', dataMudanca: atual, motivo: null },
        { status: 'em_analise', dataMudanca: antiga, motivo: null },
      ],
    };
    const repository = {
      find: vi.fn(),
      findOne: vi.fn().mockResolvedValue(pedido),
      findAndCount: vi.fn(),
    };
    const { service } = serviceWithRepository(repository);

    await expect(service.obterDetalheGestao('pedido-1')).resolves.toMatchObject(
      {
        telefone: '83999990000',
        cliente: { nome: 'Ana', email: 'ana@example.com' },
        endereco: { rua: 'Rua A', cep: '58400000' },
        frete: { modalidade: 'sedex', preco: 20, prazo_dias: 3 },
        conjuntos: [
          {
            tecido: { nome: 'Algodao', largura_cm: 140 },
            cima: {
              modelo: { nome: 'Blusa', parte: 'CIMA' },
              aderecos: [
                {
                  nome: 'Laco',
                  foto: 'https://example.com/laco.jpg',
                  coordenada_x: 0.25,
                  coordenada_y: 0.5,
                },
              ],
            },
            baixo: { modelo: { nome: 'Saia', parte: 'BAIXO' }, aderecos: [] },
          },
        ],
        historico: [
          { status: 'em_analise', data_mudanca: antiga },
          { status: 'em_producao', data_mudanca: atual },
        ],
      },
    );
  });

  it('recusa pedido em analise e registra o historico sem estoque', async () => {
    const pedido = {
      id: 'pedido-1',
      status: 'em_analise',
      precoFinal: null,
      valorParcela1: null,
      valorParcela2: null,
      motivoRecusaCancelamento: null,
    };
    const saved: unknown[] = [];
    const manager = {
      findOne: vi.fn().mockResolvedValue(pedido),
      save: vi.fn(async (_entidade: unknown, dados: unknown) => {
        saved.push(dados);
        return dados;
      }),
    };
    const repository = {
      find: vi.fn(),
      findOne: vi.fn(),
      findAndCount: vi.fn(),
    };
    const { service } = serviceWithRepository(repository, { manager });

    await expect(
      service.recusarPedido('pedido-1', { motivo: 'Fora do prazo' }),
    ).resolves.toMatchObject({
      id: 'pedido-1',
      status: 'recusado',
      motivo_recusa_cancelamento: 'Fora do prazo',
    });
    expect(saved).toContainEqual(
      expect.objectContaining({
        status: 'recusado',
        motivoRecusaCancelamento: 'Fora do prazo',
      }),
    );
  });

  it('aceita apenas pedido em analise e bloqueia transicoes invalidas', async () => {
    const pedido = {
      id: 'pedido-1',
      status: 'recusado',
      precoFinal: null,
      valorParcela1: null,
      valorParcela2: null,
      motivoRecusaCancelamento: null,
      conjuntos: [],
    };
    const manager = {
      findOne: vi.fn().mockResolvedValue(pedido),
      save: vi.fn(),
    };
    const repository = {
      find: vi.fn(),
      findOne: vi.fn(),
      findAndCount: vi.fn(),
    };
    const estoque = { baixarPedido: vi.fn() };
    const { service } = serviceWithRepository(repository, { manager, estoque });

    await expect(service.aceitarPedido('pedido-1')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(estoque.baixarPedido).not.toHaveBeenCalled();
  });

  it('aceita pedido em analise, calcula o valor final e registra o historico', async () => {
    const pedido = {
      id: 'pedido-1',
      status: 'em_analise',
      precoFinal: null,
      valorParcela1: null,
      valorParcela2: null,
      motivoRecusaCancelamento: null,
      precoFrete: 10,
      conjuntos: [{ preco: 60.01 }, { preco: 40 }],
    };
    const saved: Array<{ entidade: unknown; dados: unknown }> = [];
    const manager = {
      findOne: vi
        .fn()
        .mockResolvedValueOnce(pedido)
        .mockResolvedValueOnce(pedido),
      save: vi.fn(async (entidade: unknown, dados: unknown) => {
        saved.push({ entidade, dados });
        return dados;
      }),
    };
    const repository = {
      find: vi.fn(),
      findOne: vi.fn(),
      findAndCount: vi.fn(),
    };
    const estoque = { baixarPedido: vi.fn().mockResolvedValue(undefined) };
    const { service } = serviceWithRepository(repository, { manager, estoque });

    await expect(service.aceitarPedido('pedido-1')).resolves.toMatchObject({
      id: 'pedido-1',
      status: 'esperando_1_pag',
      preco_final: 110.01,
      valor_parcela_1: 55,
      valor_parcela_2: 55.01,
    });
    expect(estoque.baixarPedido).toHaveBeenCalledTimes(1);
    expect(saved).toContainEqual(
      expect.objectContaining({
        dados: expect.objectContaining({
          status: 'esperando_1_pag',
          precoFinal: 110.01,
          valorParcela1: 55,
          valorParcela2: 55.01,
        }),
      }),
    );
  });

  it('faz rollback sem baixar estoque quando a transacao falha', async () => {
    const pedido = {
      id: 'pedido-1',
      status: 'em_analise',
      precoFinal: null,
      valorParcela1: null,
      valorParcela2: null,
      motivoRecusaCancelamento: null,
      conjuntos: [],
    };
    const estoque = {
      baixarPedido: vi.fn().mockRejectedValue(new Error('falha no estoque')),
    };
    const manager = {
      findOne: vi
        .fn()
        .mockResolvedValueOnce(pedido)
        .mockResolvedValueOnce(pedido),
      save: vi.fn(),
    };
    const dataSource = {
      transaction: vi.fn(async (callback: (tx: unknown) => unknown) =>
        callback(manager),
      ),
    };
    const service = new PedidosService(
      dataSource as never,
      {} as never,
      {} as never,
      {} as never,
      estoque as never,
    );

    await expect(service.aceitarPedido('pedido-1')).rejects.toThrow(
      'falha no estoque',
    );
    expect(manager.save).not.toHaveBeenCalled();
  });
});

describe('PedidosService transições de status', () => {
  const id = 'pedido-1';

  function prepararTransicao(status: StatusPedido | null, linhasAfetadas = 1) {
    const pedido =
      status === null
        ? null
        : {
            id,
            numPedido: 42,
            status,
            precoFinal: 110.01,
            valorParcela1: 55,
            valorParcela2: 55.01,
            motivoRecusaCancelamento: null,
          };
    const manager = {
      findOneBy: vi.fn().mockResolvedValue(pedido),
      update: vi.fn().mockResolvedValue({ affected: linhasAfetadas }),
      insert: vi.fn(),
    };
    const repository = { find: vi.fn(), findOne: vi.fn() };
    const estoque = { devolverPedido: vi.fn() };
    const { service } = serviceWithRepository(repository, { manager, estoque });
    return { service, manager, estoque };
  }

  it.each([
    [StatusPedido.ESPERANDO_1_PAG, StatusPedido.EM_PRODUCAO],
    [StatusPedido.EM_PRODUCAO, StatusPedido.ESPERANDO_2_PAG],
    [StatusPedido.ESPERANDO_2_PAG, StatusPedido.ENVIADO],
  ])('avança de %s para %s e registra a mudança', async (de, para) => {
    const { service, manager } = prepararTransicao(de);

    await expect(service.avancarPedido(id)).resolves.toEqual({
      id,
      status: para,
      preco_final: 110.01,
      valor_parcela_1: 55,
      valor_parcela_2: 55.01,
      motivo_recusa_cancelamento: null,
    });
    expect(manager.findOneBy).toHaveBeenCalledWith(Pedido, { id });
    expect(manager.update).toHaveBeenCalledWith(
      Pedido,
      { id, status: de },
      { status: para },
    );
    expect(manager.insert).toHaveBeenCalledExactlyOnceWith(HistoricoStatus, {
      pedido: { id },
      status: para,
      motivo: null,
      dataMudanca: expect.any(Function),
    });
  });

  it.each([
    StatusPedido.EM_ANALISE,
    StatusPedido.RECUSADO,
    StatusPedido.ENVIADO,
    StatusPedido.CONCLUIDO,
    StatusPedido.CANCELADO,
  ])('rejeita avanço a partir de %s sem gravar alterações', async (status) => {
    const { service, manager } = prepararTransicao(status);

    await expect(service.avancarPedido(id)).rejects.toMatchObject({
      response: { code: 'transicao_invalida' },
    });
    expect(manager.update).not.toHaveBeenCalled();
    expect(manager.insert).not.toHaveBeenCalled();
  });

  it('retorna 404 para pedido inexistente', async () => {
    const { service, manager } = prepararTransicao(null);

    await expect(service.avancarPedido(id)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(manager.update).not.toHaveBeenCalled();
    expect(manager.insert).not.toHaveBeenCalled();
  });

  it('rejeita a transição quando outra solicitação já mudou o status', async () => {
    const { service, manager } = prepararTransicao(
      StatusPedido.ESPERANDO_1_PAG,
      0,
    );

    await expect(service.avancarPedido(id)).rejects.toMatchObject({
      response: { code: 'transicao_invalida' },
    });
    expect(manager.insert).not.toHaveBeenCalled();
  });

  it('conclui um pedido enviado e grava a data no histórico', async () => {
    const { service, manager } = prepararTransicao(StatusPedido.ENVIADO);
    const status = StatusPedido.CONCLUIDO;

    await expect(service.concluirPedido(id)).resolves.toMatchObject({
      id,
      status,
    });
    expect(manager.update).toHaveBeenCalledWith(
      Pedido,
      { id, status: StatusPedido.ENVIADO },
      { status },
    );
    expect(manager.insert).toHaveBeenCalledExactlyOnceWith(HistoricoStatus, {
      pedido: { id },
      status,
      motivo: null,
      dataMudanca: expect.any(Function),
    });
  });

  it.each(
    Object.values(StatusPedido).filter(
      (status) => status !== StatusPedido.ENVIADO,
    ),
  )('rejeita conclusão a partir de %s', async (status) => {
    const { service, manager } = prepararTransicao(status);
    await expect(service.concluirPedido(id)).rejects.toMatchObject({
      response: { statusCode: 409, status_atual: status },
    });
    expect(manager.update).not.toHaveBeenCalled();
  });

  it.each([
    StatusPedido.ESPERANDO_1_PAG,
    StatusPedido.EM_PRODUCAO,
    StatusPedido.ESPERANDO_2_PAG,
  ])(
    'cancela a partir de %s, devolve o estoque e retorna o texto do WhatsApp',
    async (status) => {
      const { service, manager, estoque } = prepararTransicao(status);
      const motivo = 'Solicitação da cliente';
      const cancelado = StatusPedido.CANCELADO;

      await expect(
        service.cancelarPedido(id, {
          motivo: `  ${motivo}  `,
          confirmado: true,
        }),
      ).resolves.toMatchObject({
        id,
        status: cancelado,
        motivo_recusa_cancelamento: motivo,
        mensagemWhatsApp: `Olá! O pedido nº 42 foi cancelado. Motivo: ${motivo}`,
      });
      expect(manager.update).toHaveBeenCalledWith(
        Pedido,
        { id, status },
        {
          status: cancelado,
          motivoRecusaCancelamento: motivo,
        },
      );
      expect(manager.insert).toHaveBeenCalledExactlyOnceWith(HistoricoStatus, {
        pedido: { id },
        status: cancelado,
        motivo,
        dataMudanca: expect.any(Function),
      });
      expect(estoque.devolverPedido).toHaveBeenCalledExactlyOnceWith(
        manager,
        expect.objectContaining({ id, status: cancelado }),
      );
    },
  );

  it('só devolve materiais se a transição para cancelado for efetivada', async () => {
    const { service, estoque } = prepararTransicao(StatusPedido.EM_PRODUCAO, 0);

    await expect(
      service.cancelarPedido(id, { motivo: 'Solicitação', confirmado: true }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(estoque.devolverPedido).not.toHaveBeenCalled();
  });

  it.each([
    [StatusPedido.EM_ANALISE, 'está em análise'],
    [StatusPedido.RECUSADO, 'já foi recusado'],
    [StatusPedido.ENVIADO, 'já foi enviado'],
    [StatusPedido.CONCLUIDO, 'já foi concluído'],
    [StatusPedido.CANCELADO, 'já foi cancelado'],
  ])(
    'explica por que um pedido %s não pode ser cancelado',
    async (status, explicacao) => {
      const { service, manager } = prepararTransicao(status);

      await expect(
        service.cancelarPedido(id, { motivo: 'Solicitação', confirmado: true }),
      ).rejects.toMatchObject({
        response: {
          statusCode: 409,
          status_atual: status,
          message: expect.stringContaining(explicacao),
        },
      });
      expect(manager.update).not.toHaveBeenCalled();
    },
  );

  it.each([
    undefined,
    { motivo: '   ', confirmado: true },
    { motivo: 'x'.repeat(501), confirmado: true },
    { motivo: 'Solicitação' },
    { motivo: 'Solicitação', confirmado: false },
    { motivo: 'Solicitação', confirmado: 'true' },
  ])(
    'rejeita cancelamento sem motivo válido ou sem confirmação explícita',
    async (body) => {
      const { service, manager } = prepararTransicao(StatusPedido.EM_PRODUCAO);

      await expect(
        service.cancelarPedido(id, body as never),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(manager.findOneBy).not.toHaveBeenCalled();
    },
  );
});
