import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { validarCriarPedido } from './pedido-validacao.js';

const ID_TECIDO = '00000000-0000-4000-8000-0000000000d1';
const ID_MODELO_CIMA = '00000000-0000-4000-8000-0000000000d2';
const ID_MODELO_BAIXO = '00000000-0000-4000-8000-0000000000d3';
const ID_ADERECO = '00000000-0000-4000-8000-0000000000d4';

const aderecoValido = () => ({
  id_adereco: ID_ADERECO,
  coordenada_x: 0.25,
  coordenada_y: 0.4,
});

const conjuntoValido = () => ({
  id_tecido: ID_TECIDO,
  observacao: '  Busto 94cm  ',
  cima: {
    id_modelo: ID_MODELO_CIMA,
    tamanho: 'M',
    aderecos: [aderecoValido()],
  },
  baixo: { id_modelo: ID_MODELO_BAIXO, tamanho: 'P' },
});

const enderecoValido = () => ({
  cep: '58400-100',
  numero: '10',
  complemento: '',
});

const corpoValido = () => ({
  telefone: '(83) 99999-0000',
  endereco: enderecoValido(),
  modalidade_frete: 'padrao',
  data_entrega_prevista: '2026-11-27',
  conjuntos: [conjuntoValido()],
});

const base = corpoValido();
const conjunto = conjuntoValido();
const comEndereco = (alteracao: object) => ({
  ...base,
  endereco: { ...base.endereco, ...alteracao },
});
const comConjunto = (alteracao: object) => ({
  ...base,
  conjuntos: [{ ...conjunto, ...alteracao }],
});
const comCima = (alteracao: object) =>
  comConjunto({ cima: { ...conjunto.cima, ...alteracao } });
const comBaixo = (alteracao: object) =>
  comConjunto({ baixo: { ...conjunto.baixo, ...alteracao } });
const comCoordenada = (alteracao: object) =>
  comCima({ aderecos: [{ ...aderecoValido(), ...alteracao }] });
const NOME_FOTO_VALIDO = '00000000-0000-4000-8000-0000000000a1.png';

describe('validarCriarPedido', () => {
  it('normaliza um corpo válido', () => {
    expect(validarCriarPedido(corpoValido())).toEqual({
      telefone: '83999990000',
      endereco: {
        cep: '58400100',
        numero: '10',
        complemento: null,
        rua: null,
        bairro: null,
      },
      modalidadeFrete: 'padrao',
      dataEntregaPrevista: '2026-11-27',
      conjuntos: [
        {
          idTecido: ID_TECIDO,
          observacao: 'Busto 94cm',
          fotoCliente: null,
          cima: {
            idModelo: ID_MODELO_CIMA,
            tamanho: 'M',
            aderecos: [
              { idAdereco: ID_ADERECO, coordenadaX: 0.25, coordenadaY: 0.4 },
            ],
          },
          baixo: { idModelo: ID_MODELO_BAIXO, tamanho: 'P', aderecos: [] },
        },
      ],
    });
  });

  it('aceita o máximo de 6 conjuntos', () => {
    const corpo = {
      ...corpoValido(),
      conjuntos: Array.from({ length: 6 }, conjuntoValido),
    };
    expect(validarCriarPedido(corpo).conjuntos).toHaveLength(6);
  });

  it('ignora campos extras como preços, status, cidade e estado', () => {
    const corpo = {
      ...corpoValido(),
      preco_final: 1,
      status: 'concluido',
      endereco: { ...enderecoValido(), cidade: 'Floriano', estado: 'PI' },
    };
    const result = validarCriarPedido(corpo);
    expect(result).not.toHaveProperty('preco_final');
    expect(result).not.toHaveProperty('status');
    expect(result.endereco).not.toHaveProperty('cidade');
    expect(result.endereco).not.toHaveProperty('estado');
  });

  it('mantém rua e bairro enviados, sem espaços nas pontas', () => {
    const corpo = comEndereco({ rua: ' Rua J ', bairro: ' Bom Lugar ' });
    expect(validarCriarPedido(corpo).endereco).toMatchObject({
      rua: 'Rua J',
      bairro: 'Bom Lugar',
    });
  });

  it.each(['s/n', 'S/N', 'sn'])(
    'normaliza o número "%s" para S/N',
    (numero) => {
      expect(validarCriarPedido(comEndereco({ numero })).endereco.numero).toBe(
        'S/N',
      );
    },
  );

  it('lança BadRequestException com o nome do campo', () => {
    expect(() => validarCriarPedido({ ...base, telefone: '123' })).toThrow(
      BadRequestException,
    );
    expect(() => validarCriarPedido({ ...base, telefone: '123' })).toThrow(
      'telefone inválido',
    );
  });

  it('aceita o nome de foto devolvido pelo upload', () => {
    const corpo = comConjunto({ foto_cliente: NOME_FOTO_VALIDO });
    expect(validarCriarPedido(corpo).conjuntos[0].fotoCliente).toBe(
      NOME_FOTO_VALIDO,
    );
  });

  it.each(['', null, undefined])(
    'foto_cliente vazio (%s) vira nulo',
    (valor) => {
      expect(
        validarCriarPedido(comConjunto({ foto_cliente: valor })).conjuntos[0]
          .fotoCliente,
      ).toBeNull();
    },
  );

  const casos: Array<[string, unknown, string]> = [
    ['corpo nulo', null, 'corpo'],
    ['telefone curto', { ...base, telefone: '123' }, 'telefone'],
    ['telefone com letras', { ...base, telefone: '83abc9999' }, 'telefone'],
    ['cep com 7 dígitos', comEndereco({ cep: '5840000' }), 'endereco.cep'],
    ['cep com letras', comEndereco({ cep: '5840A-000' }), 'endereco.cep'],
    ['rua muito longa', comEndereco({ rua: 'x'.repeat(151) }), 'endereco.rua'],
    [
      'bairro muito longo',
      comEndereco({ bairro: 'x'.repeat(101) }),
      'endereco.bairro',
    ],
    ['numero ausente', comEndereco({ numero: undefined }), 'endereco.numero'],
    [
      'complemento muito longo',
      comEndereco({ complemento: 'x'.repeat(251) }),
      'endereco.complemento',
    ],
    [
      'modalidade inexistente',
      { ...base, modalidade_frete: 'retirada' },
      'modalidade_frete',
    ],
    [
      'data inexistente',
      { ...base, data_entrega_prevista: '2026-02-30' },
      'data_entrega_prevista',
    ],
    [
      'data em outro formato',
      { ...base, data_entrega_prevista: '27/11/2026' },
      'data_entrega_prevista',
    ],
    ['sem conjuntos', { ...base, conjuntos: [] }, 'conjuntos'],
    [
      'mais de 6 conjuntos',
      { ...base, conjuntos: Array.from({ length: 7 }, conjuntoValido) },
      'conjuntos',
    ],
    ['conjuntos não é lista', { ...base, conjuntos: {} }, 'conjuntos'],
    [
      'id_tecido fora do formato',
      comConjunto({ id_tecido: 'abc' }),
      'conjuntos[0].id_tecido',
    ],
    [
      'id_modelo de baixo fora do formato',
      comBaixo({ id_modelo: '123' }),
      'conjuntos[0].baixo.id_modelo',
    ],
    [
      'tamanho inexistente',
      comCima({ tamanho: 'XG' }),
      'conjuntos[0].cima.tamanho',
    ],
    [
      'aderecos não é lista',
      comBaixo({ aderecos: 'perola' }),
      'conjuntos[0].baixo.aderecos',
    ],
    [
      'coordenada_x acima de 1',
      comCoordenada({ coordenada_x: 1.5 }),
      'conjuntos[0].cima.aderecos[0].coordenada_x',
    ],
    [
      'coordenada_y negativa',
      comCoordenada({ coordenada_y: -0.1 }),
      'conjuntos[0].cima.aderecos[0].coordenada_y',
    ],
    [
      'coordenada com 5 casas',
      comCoordenada({ coordenada_x: 0.12345 }),
      'conjuntos[0].cima.aderecos[0].coordenada_x',
    ],
    [
      'coordenada como texto',
      comCoordenada({ coordenada_x: '0.5' }),
      'conjuntos[0].cima.aderecos[0].coordenada_x',
    ],
    [
      'observacao muito longa',
      comConjunto({ observacao: 'x'.repeat(501) }),
      'conjuntos[0].observacao',
    ],
    [
      'mais de 30 adereços',
      comCima({ aderecos: Array.from({ length: 31 }, aderecoValido) }),
      'conjuntos[0].cima.aderecos',
    ],
    [
      'foto_cliente com caminho',
      comConjunto({ foto_cliente: '../x.png' }),
      'conjuntos[0].foto_cliente',
    ],
    [
      'foto_cliente com extensão não permitida',
      comConjunto({ foto_cliente: '00000000-0000-4000-8000-0000000000a1.exe' }),
      'conjuntos[0].foto_cliente',
    ],
    [
      'foto_cliente numérico',
      comConjunto({ foto_cliente: 5 }),
      'conjuntos[0].foto_cliente',
    ],
  ];

  it.each(casos)('rejeita %s', (_nome, corpo, campo) => {
    expect(() => validarCriarPedido(corpo)).toThrow(`${campo} inválido`);
  });
});

describe('validarCriarPedido: análise do valor limite', () => {
  it.each([
    ['numero', 20],
    ['rua', 150],
    ['bairro', 100],
    ['complemento', 250],
  ])('aceita endereco.%s com exatamente %i caracteres', (campo, max) => {
    const valor = 'x'.repeat(max);
    const result = validarCriarPedido(comEndereco({ [campo]: valor }));
    expect(result.endereco).toHaveProperty(campo, valor);
  });

  it('rejeita numero com 21 caracteres ou só com espaços', () => {
    for (const numero of ['x'.repeat(21), '   ']) {
      expect(() => validarCriarPedido(comEndereco({ numero }))).toThrow(
        'endereco.numero inválido',
      );
    }
  });

  it('aceita observacao com exatamente 500 caracteres', () => {
    const observacao = 'x'.repeat(500);
    const result = validarCriarPedido(comConjunto({ observacao }));
    expect(result.conjuntos[0].observacao).toBe(observacao);
  });

  it('aceita exatamente 30 adereços', () => {
    const aderecos = Array.from({ length: 30 }, aderecoValido);
    const result = validarCriarPedido(comCima({ aderecos }));
    expect(result.conjuntos[0].cima.aderecos).toHaveLength(30);
  });

  it.each([0, 1])('aceita a coordenada no limite %i', (limite) => {
    const result = validarCriarPedido(
      comCoordenada({ coordenada_x: limite, coordenada_y: limite }),
    );
    expect(result.conjuntos[0].cima.aderecos[0]).toMatchObject({
      coordenadaX: limite,
      coordenadaY: limite,
    });
  });

  it.each(['58400100', '  58400-100  '])('aceita o cep "%s"', (cep) => {
    expect(validarCriarPedido(comEndereco({ cep })).endereco.cep).toBe(
      '58400100',
    );
  });

  it.each(['158400-100', '58400-1000'])(
    'rejeita cep com dígito sobrando (%s)',
    (cep) => {
      expect(() => validarCriarPedido(comEndereco({ cep }))).toThrow(
        'endereco.cep inválido',
      );
    },
  );

  it.each(['083999990000', '839999900001'])(
    'rejeita telefone com dígito sobrando (%s)',
    (telefone) => {
      expect(() => validarCriarPedido({ ...base, telefone })).toThrow(
        'telefone inválido',
      );
    },
  );

  it.each([`x${ID_TECIDO}`, `${ID_TECIDO}x`])(
    'rejeita UUID com caractere sobrando (%s)',
    (id) => {
      expect(() => validarCriarPedido(comConjunto({ id_tecido: id }))).toThrow(
        'conjuntos[0].id_tecido inválido',
      );
    },
  );

  it.each(['12026-11-27', '2026-11-270'])(
    'rejeita data com dígito sobrando (%s)',
    (data) => {
      expect(() =>
        validarCriarPedido({ ...base, data_entrega_prevista: data }),
      ).toThrow('data_entrega_prevista inválido');
    },
  );

  it.each(['sn2', 'casa sn'])('não converte "%s" em S/N', (numero) => {
    expect(validarCriarPedido(comEndereco({ numero })).endereco.numero).toBe(
      numero,
    );
  });
});
