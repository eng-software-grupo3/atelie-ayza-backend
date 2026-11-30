import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, EntityManager, In } from 'typeorm';
import { AgendaOcupado } from '../agenda/entities/agenda-ocupado.entity.js';
import { Adereco } from '../catalogo/entities/adereco.entity.js';
import { Modelo, ParteModelo } from '../catalogo/entities/modelo.entity.js';
import { Tecido } from '../catalogo/entities/tecido.entity.js';
import { CepService } from '../cep/cep.service.js';
import { FreteService, type CotacaoFrete } from '../frete/frete.service.js';
import { EstoqueService } from '../estoque/estoque.service.js';
import { Endereco } from '../pessoas/entities/endereco.entity.js';
import { Usuario } from '../pessoas/entities/usuario.entity.js';
import { AderecoPeca } from './entities/adereco-peca.entity.js';
import { Conjunto } from './entities/conjunto.entity.js';
import { ModalidadeFrete, StatusPedido } from './entities/enums.js';
import { HistoricoStatus } from './entities/historico-status.entity.js';
import { Peca } from './entities/peca.entity.js';
import { Pedido } from './entities/pedido.entity.js';
import {
  validarCriarPedido,
  type EnderecoValidado,
  type PedidoValidado,
} from './pedido-validacao.js';
import type {
  CancelarPedidoDto,
  PedidoAcaoDto,
  PedidoCanceladoDto,
  PedidoDetalheDto,
  PedidoGestaoDetalheDto,
  PedidoGestaoPaginaDto,
  PedidoListaDto,
  RecusarPedidoDto,
} from './pedidos.dto.js';
import { calcularPrecoPedido, type ConjuntoParaPreco, type PrecoPedido } from './preco-pedido.js';

type Catalogo = {
  modelos: Map<string, Modelo>;
  tecidos: Map<string, Tecido>;
  aderecos: Map<string, Adereco>;
};

type EnderecoCompleto = {
  cep: string;
  rua: string;
  numero: string;
  complemento: string | null;
  bairro: string;
  cidade: string;
  estado: string;
};

export type PedidoCriado = {
  id: string;
  num_pedido: number;
  status: StatusPedido;
  data_entrega_prevista: string;
  modalidade_frete: ModalidadeFrete;
  preco_frete: number;
  prazo_frete_dias: number;
  preco_final: number | null;
  conjuntos: Array<{ id: string; preco: number }>;
};

const PROXIMO_STATUS: Partial<Record<StatusPedido, StatusPedido>> = {
  [StatusPedido.ESPERANDO_1_PAG]: StatusPedido.EM_PRODUCAO,
  [StatusPedido.EM_PRODUCAO]: StatusPedido.ESPERANDO_2_PAG,
  [StatusPedido.ESPERANDO_2_PAG]: StatusPedido.ENVIADO,
};

const IMPEDIMENTOS_CANCELAMENTO: Record<StatusPedido, string | null> = {
  [StatusPedido.EM_ANALISE]: 'O pedido ainda está em análise. Use a recusa para encerrar a análise.',
  [StatusPedido.RECUSADO]: 'O pedido já foi recusado.',
  [StatusPedido.ESPERANDO_1_PAG]: null,
  [StatusPedido.EM_PRODUCAO]: null,
  [StatusPedido.ESPERANDO_2_PAG]: null,
  [StatusPedido.ENVIADO]: 'O pedido já foi enviado.',
  [StatusPedido.CONCLUIDO]: 'O pedido já foi concluído.',
  [StatusPedido.CANCELADO]: 'O pedido já foi cancelado.',
};

function conflito(code: string, message: string, extra: object = {}): ConflictException {
  return new ConflictException({ statusCode: 409, error: 'Conflict', code, message, ...extra });
}

function validarMotivo(valor: unknown): string {
  const motivo = typeof valor === 'string' ? valor.trim() : '';
  if (!motivo || motivo.length > 500) {
    throw new BadRequestException('motivo obrigatório (máximo 500 caracteres)');
  }
  return motivo;
}

function acaoPedido(pedido: Pedido) {
  return {
    id: pedido.id,
    status: pedido.status,
    preco_final: pedido.precoFinal,
    valor_parcela_1: pedido.valorParcela1,
    valor_parcela_2: pedido.valorParcela2,
    motivo_recusa_cancelamento: pedido.motivoRecusaCancelamento,
  };
}

@Injectable()
export class PedidosService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly frete: FreteService,
    private readonly config: ConfigService,
    private readonly cep: CepService,
    private readonly estoque: EstoqueService,
  ) {}

  async listarGestao(
    statusInformado?: unknown,
    paginaInformada?: unknown,
    limiteInformado?: unknown,
    ordemInformada?: unknown,
  ): Promise<PedidoGestaoPaginaDto> {
    const pagina = this.paginaGestao(paginaInformada);
    const limite = this.limiteGestao(limiteInformado);
    const ordem = this.ordemGestao(ordemInformada);

    let status: StatusPedido | undefined;
    if (statusInformado !== undefined && statusInformado !== null && statusInformado !== '') {
      const valor = String(statusInformado).toLowerCase();
      if (valor !== 'todos') {
        if (!Object.values(StatusPedido).includes(valor as StatusPedido)) {
          throw new BadRequestException('status inválido');
        }
        status = valor as StatusPedido;
      }
    }

    const [pedidos, total] = await this.dataSource.getRepository(Pedido).findAndCount({
      where: status ? { status } : {},
      relations: { cliente: true },
      order: { dataPedido: ordem, numPedido: ordem },
      skip: (pagina - 1) * limite,
      take: limite,
    });

    return {
      dados: pedidos.map((pedido) => ({
        id: pedido.id,
        num_pedido: pedido.numPedido,
        status: pedido.status,
        data_pedido: pedido.dataPedido,
        data_entrega_prevista: pedido.dataEntregaPrevista,
        preco_estimado: pedido.precoEstimado,
        preco_final: pedido.precoFinal,
        cliente: {
          id: pedido.cliente.id,
          nome: pedido.cliente.nome,
          email: pedido.cliente.email,
          foto_url: pedido.cliente.fotoUrl,
        },
      })),
      pagina,
      limite,
      total,
      total_paginas: Math.ceil(total / limite),
    };
  }

  async obterDetalheGestao(id: string): Promise<PedidoGestaoDetalheDto> {
    const pedido = await this.dataSource.getRepository(Pedido).findOne({
      where: { id },
      relations: {
        cliente: true,
        endereco: true,
        conjuntos: {
          tecido: true,
          pecaCima: { modelo: true, adereco: { adereco: true } },
          pecaBaixo: { modelo: true, adereco: { adereco: true } },
        },
        historico: true,
      },
    });
    if (!pedido) throw new NotFoundException('Pedido não encontrado');

    const mapPeca = (peca: Peca) => ({
      id: peca.id,
      tamanho: peca.tamanho,
      modelo: {
        id: peca.modelo.id,
        nome: peca.modelo.nome,
        parte: peca.modelo.parte,
        svg_url: peca.modelo.svgUrl,
      },
      aderecos: peca.adereco.map((aplicacao) => ({
        id_adereco: aplicacao.adereco.id,
        nome: aplicacao.adereco.nome,
        foto: aplicacao.adereco.foto,
        coordenada_x: Number(aplicacao.coordenadaX),
        coordenada_y: Number(aplicacao.coordenadaY),
      })),
    });

    return {
      id: pedido.id,
      num_pedido: pedido.numPedido,
      status: pedido.status,
      data_pedido: pedido.dataPedido,
      data_entrega_prevista: pedido.dataEntregaPrevista,
      preco_estimado: pedido.precoEstimado,
      preco_final: pedido.precoFinal,
      cliente: {
        id: pedido.cliente.id,
        nome: pedido.cliente.nome,
        email: pedido.cliente.email,
        foto_url: pedido.cliente.fotoUrl,
      },
      telefone: pedido.telefone,
      endereco: {
        rua: pedido.endereco.rua,
        numero: pedido.endereco.numero,
        complemento: pedido.endereco.complemento,
        bairro: pedido.endereco.bairro,
        cidade: pedido.endereco.cidade,
        estado: pedido.endereco.estado,
        cep: pedido.endereco.cep,
      },
      frete: {
        modalidade: pedido.modalidadeFrete,
        preco: pedido.precoFrete,
        prazo_dias: pedido.prazoFreteDias,
      },
      motivo_recusa_cancelamento: pedido.motivoRecusaCancelamento,
      conjuntos: pedido.conjuntos.map((conjunto) => ({
        id: conjunto.id,
        tecido: {
          id: conjunto.tecido.id,
          nome: conjunto.tecido.nome,
          foto: conjunto.tecido.foto,
          largura_cm: conjunto.tecido.larguraCm,
        },
        preco: conjunto.preco,
        observacao: conjunto.observacao,
        foto_cliente: conjunto.fotoCliente,
        cima: mapPeca(conjunto.pecaCima),
        baixo: mapPeca(conjunto.pecaBaixo),
      })),
      historico: [...pedido.historico]
        .sort((a, b) => a.dataMudanca.getTime() - b.dataMudanca.getTime())
        .map((item) => ({
          status: item.status,
          data_mudanca: item.dataMudanca,
          motivo: item.motivo,
        })),
    };
  }

  private paginaGestao(valor?: unknown): number {
    const pagina = valor === undefined || valor === '' ? 1 : Number(valor);
    if (!Number.isInteger(pagina) || pagina < 1) {
      throw new BadRequestException('pagina inválida');
    }
    return pagina;
  }

  private limiteGestao(valor?: unknown): number {
    const limite = valor === undefined || valor === '' ? 10 : Number(valor);
    if (!Number.isInteger(limite) || limite < 1 || limite > 100) {
      throw new BadRequestException('limite inválido');
    }
    return limite;
  }

  private ordemGestao(valor?: unknown): 'ASC' | 'DESC' {
    if (valor === undefined || valor === '') return 'DESC';
    const ordem = String(valor).toLowerCase();
    if (ordem === 'asc') return 'ASC';
    if (ordem === 'desc') return 'DESC';
    throw new BadRequestException('ordem inválida');
  }

  async listar(user: Usuario): Promise<PedidoListaDto[]> {
    const pedidos = await this.dataSource.getRepository(Pedido).find({
      where: { cliente: { id: user.id } },
      order: { dataPedido: 'DESC', numPedido: 'DESC' },
    });
    return pedidos.map((pedido) => ({
      id: pedido.id,
      num_pedido: pedido.numPedido,
      status: pedido.status,
      data_pedido: pedido.dataPedido,
      data_entrega_prevista: pedido.dataEntregaPrevista,
      preco_final: pedido.precoFinal,
      preco_frete: pedido.precoFrete,
      modalidade_frete: pedido.modalidadeFrete,
      valor_parcela_1: pedido.valorParcela1,
      valor_parcela_2: pedido.valorParcela2,
      motivo_recusa_cancelamento: pedido.motivoRecusaCancelamento,
    }));
  }

  async obterDetalhe(user: Usuario, id: string): Promise<PedidoDetalheDto> {
    const pedido = await this.dataSource.getRepository(Pedido).findOne({
      where: { id, cliente: { id: user.id } },
      relations: {
        endereco: true,
        conjuntos: {
          tecido: true,
          pecaCima: { modelo: true, adereco: { adereco: true } },
          pecaBaixo: { modelo: true, adereco: { adereco: true } },
        },
        historico: true,
      },
    });
    if (!pedido) throw new NotFoundException('Pedido não encontrado');

    const mapPeca = (peca: Peca) => ({
      id: peca.id,
      id_modelo: peca.modelo.id,
      modelo: peca.modelo.nome,
      parte: peca.modelo.parte,
      tamanho: peca.tamanho,
      aderecos: peca.adereco.map((aplicacao) => ({
        id_adereco: aplicacao.adereco.id,
        nome: aplicacao.adereco.nome,
        coordenada_x: Number(aplicacao.coordenadaX),
        coordenada_y: Number(aplicacao.coordenadaY),
      })),
    });

    return {
      id: pedido.id,
      num_pedido: pedido.numPedido,
      status: pedido.status,
      data_pedido: pedido.dataPedido,
      data_entrega_prevista: pedido.dataEntregaPrevista,
      preco_final: pedido.precoFinal,
      preco_frete: pedido.precoFrete,
      modalidade_frete: pedido.modalidadeFrete,
      prazo_frete_dias: pedido.prazoFreteDias,
      valor_parcela_1: pedido.valorParcela1,
      valor_parcela_2: pedido.valorParcela2,
      motivo_recusa_cancelamento: pedido.motivoRecusaCancelamento,
      endereco: {
        rua: pedido.endereco.rua,
        numero: pedido.endereco.numero,
        complemento: pedido.endereco.complemento,
        bairro: pedido.endereco.bairro,
        cidade: pedido.endereco.cidade,
        estado: pedido.endereco.estado,
        cep: pedido.endereco.cep,
      },
      conjuntos: pedido.conjuntos.map((conjunto) => ({
        id: conjunto.id,
        id_tecido: conjunto.tecido.id,
        tecido: conjunto.tecido.nome,
        preco: conjunto.preco,
        observacao: conjunto.observacao,
        foto_cliente: conjunto.fotoCliente,
        cima: mapPeca(conjunto.pecaCima),
        baixo: mapPeca(conjunto.pecaBaixo),
      })),
      historico: [...pedido.historico]
        .sort((a, b) => a.dataMudanca.getTime() - b.dataMudanca.getTime())
        .map((item) => ({
          status: item.status,
          data_mudanca: item.dataMudanca,
          motivo: item.motivo,
        })),
    };
  }

  async aceitarPedido(id: string): Promise<PedidoAcaoDto> {
    return this.dataSource.transaction(async (manager) => {
      const pedidoBloqueado = await manager.findOne(Pedido, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!pedidoBloqueado) throw new NotFoundException('Pedido não encontrado');
      if (pedidoBloqueado.status !== StatusPedido.EM_ANALISE) {
        throw conflito('transicao_invalida', 'Só pedidos em análise podem ser aceitos');
      }

      const pedido = await manager.findOne(Pedido, {
        where: { id },
        relations: {
          conjuntos: {
            tecido: true,
            pecaCima: { modelo: true, adereco: { adereco: true } },
            pecaBaixo: { modelo: true, adereco: { adereco: true } },
          },
        },
      });
      if (!pedido) throw new NotFoundException('Pedido não encontrado');
      if (pedido.status !== StatusPedido.EM_ANALISE) {
        throw conflito('transicao_invalida', 'Só pedidos em análise podem ser aceitos');
      }
      await this.estoque.baixarPedido(manager, pedido);
      const precoFinalCentavos = pedido.conjuntos.reduce(
        (centavos, conjunto) => centavos + this.cents(conjunto.preco),
        this.cents(pedido.precoFrete),
      );
      const parcela1Centavos = Math.floor(precoFinalCentavos / 2);
      const parcela2Centavos = precoFinalCentavos - parcela1Centavos;
      const precoFinal = precoFinalCentavos / 100;
      pedido.precoFinal = precoFinal;
      pedido.valorParcela1 = parcela1Centavos / 100;
      pedido.valorParcela2 = parcela2Centavos / 100;
      pedido.status = StatusPedido.ESPERANDO_1_PAG;
      await manager.save(Pedido, pedido);
      await manager.save(HistoricoStatus, {
        pedido,
        status: StatusPedido.ESPERANDO_1_PAG,
        motivo: null,
      });

      return acaoPedido(pedido);
    });
  }

  async recusarPedido(id: string, corpo: RecusarPedidoDto): Promise<PedidoAcaoDto> {
    const motivo = validarMotivo(corpo?.motivo);

    return this.dataSource.transaction(async (manager) => {
      const pedido = await manager.findOne(Pedido, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!pedido) throw new NotFoundException('Pedido não encontrado');
      if (pedido.status !== StatusPedido.EM_ANALISE) {
        throw conflito('transicao_invalida', 'Só pedidos em análise podem ser recusados');
      }

      pedido.status = StatusPedido.RECUSADO;
      pedido.motivoRecusaCancelamento = motivo;
      await manager.save(Pedido, pedido);
      await manager.save(HistoricoStatus, {
        pedido,
        status: StatusPedido.RECUSADO,
        motivo,
      });

      return acaoPedido(pedido);
    });
  }

  async avancarPedido(id: string): Promise<PedidoAcaoDto> {
    return this.dataSource.transaction(async (manager) => {
      const pedido = await manager.findOneBy(Pedido, { id });
      if (!pedido) throw new NotFoundException('Pedido não encontrado');

      const status = PROXIMO_STATUS[pedido.status];
      if (!status) {
        throw conflito('transicao_invalida', 'O pedido não pode avançar a partir do status atual');
      }

      await this.alterarStatus(manager, pedido, status);
      return acaoPedido(pedido);
    });
  }

  async concluirPedido(id: string): Promise<PedidoAcaoDto> {
    return this.dataSource.transaction(async (manager) => {
      const pedido = await manager.findOneBy(Pedido, { id });
      if (!pedido) throw new NotFoundException('Pedido não encontrado');
      if (pedido.status !== StatusPedido.ENVIADO) {
        throw conflito('transicao_invalida', 'Só pedidos enviados podem ser concluídos', {
          status_atual: pedido.status,
        });
      }

      await this.alterarStatus(manager, pedido, StatusPedido.CONCLUIDO);
      return acaoPedido(pedido);
    });
  }

  async cancelarPedido(id: string, corpo: CancelarPedidoDto): Promise<PedidoCanceladoDto> {
    const motivo = validarMotivo(corpo?.motivo);
    if (corpo?.confirmado !== true) {
      throw new BadRequestException('Confirmação obrigatória para cancelar o pedido');
    }

    return this.dataSource.transaction(async (manager) => {
      const pedido = await manager.findOneBy(Pedido, { id });
      if (!pedido) throw new NotFoundException('Pedido não encontrado');

      const impedimento = IMPEDIMENTOS_CANCELAMENTO[pedido.status];
      if (impedimento !== null) {
        throw conflito('transicao_invalida', impedimento, { status_atual: pedido.status });
      }

      await this.alterarStatus(manager, pedido, StatusPedido.CANCELADO, motivo);
      return {
        ...acaoPedido(pedido),
        mensagemWhatsApp: `Olá! O pedido nº ${pedido.numPedido} foi cancelado. Motivo: ${motivo}`,
      };
    });
  }

  private async alterarStatus(
    manager: EntityManager,
    pedido: Pedido,
    status: StatusPedido,
    motivo: string | null = null,
  ): Promise<void> {
    const id = pedido.id;
    const alteracoes = motivo === null ? { status } : { status, motivoRecusaCancelamento: motivo };
    const { affected } = await manager.update(Pedido, { id, status: pedido.status }, alteracoes);
    if (affected !== 1) {
      throw conflito('transicao_invalida', 'O status do pedido mudou. Consulte o pedido antes de tentar novamente');
    }

    await manager.insert(HistoricoStatus, {
      pedido: { id },
      status,
      motivo,
      dataMudanca: () => 'clock_timestamp()',
    });
    Object.assign(pedido, alteracoes);
  }

  private cents(valor: number): number {
    return Math.round(valor * 100);
  }

  async create(user: Usuario, corpo: unknown): Promise<PedidoCriado> {
    const pedido = validarCriarPedido(corpo);
    // As consultas externas (CEP e frete) ficam fora da transação para não segurar uma conexão do banco.
    const endereco = await this.resolverEndereco(pedido.endereco);
    const cotacao = await this.cotarFrete(pedido, endereco);
    const diasMinimos = this.prazoConfeccao() + cotacao.prazo_frete_dias;

    return this.dataSource.transaction(async (manager) => {
      const catalogo = await this.carregarCatalogo(manager, pedido);
      this.validarPartes(pedido, catalogo);
      await this.validarData(manager, pedido.dataEntregaPrevista, diasMinimos);
      const precos = calcularPrecoPedido(this.paraPreco(pedido, catalogo), cotacao.preco);
      return this.gravar(manager, user, pedido, endereco, cotacao, precos, catalogo);
    });
  }

  private prazoConfeccao(): number {
    const bruto = this.config.get<string>('PRAZO_CONFECCAO_DIAS');
    const dias = bruto === undefined ? 3 : Number(bruto);
    if (!Number.isInteger(dias) || dias < 0) {
      throw new InternalServerErrorException('PRAZO_CONFECCAO_DIAS inválido');
    }
    return dias;
  }

  // Cidade e estado vêm sempre do ViaCEP: o que o cliente digitar não vale para o frete.
  // Rua e bairro também vêm dele, e só são exigidos do cliente quando o ViaCEP não os traz.
  private async resolverEndereco(enviado: EnderecoValidado): Promise<EnderecoCompleto> {
    const viacep = await this.cep.consultar(enviado.cep);
    const rua = viacep.logradouro ?? enviado.rua;
    const bairro = viacep.bairro ?? enviado.bairro;
    if (!rua) throw new BadRequestException('endereco.rua obrigatório para este CEP');
    if (!bairro) throw new BadRequestException('endereco.bairro obrigatório para este CEP');
    return {
      cep: viacep.cep,
      rua: rua.slice(0, 150),
      numero: enviado.numero,
      complemento: enviado.complemento,
      bairro: bairro.slice(0, 100),
      cidade: viacep.cidade.slice(0, 100),
      estado: viacep.estado,
    };
  }

  private async cotarFrete(pedido: PedidoValidado, endereco: EnderecoCompleto): Promise<CotacaoFrete> {
    let cotacoes: CotacaoFrete[];
    try {
      cotacoes = await this.frete.cotar({
        cep: endereco.cep,
        cidade: endereco.cidade,
        estado: endereco.estado,
        conjuntos: pedido.conjuntos.length,
      });
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw new ServiceUnavailableException('Serviço de frete indisponível');
    }
    const cotacao = cotacoes.find((c) => c.modalidade === pedido.modalidadeFrete);
    if (!cotacao) throw new BadRequestException('modalidade_frete não atendida para o CEP');
    return cotacao;
  }

  private async carregarCatalogo(manager: EntityManager, pedido: PedidoValidado): Promise<Catalogo> {
    const idsModelos = new Set<string>();
    const idsTecidos = new Set<string>();
    const idsAderecos = new Set<string>();
    for (const c of pedido.conjuntos) {
      idsTecidos.add(c.idTecido);
      for (const peca of [c.cima, c.baixo]) {
        idsModelos.add(peca.idModelo);
        for (const a of peca.aderecos) idsAderecos.add(a.idAdereco);
      }
    }

    // Consultas em sequência: a transação usa uma única conexão.
    const modelos = await manager.find(Modelo, {
      where: { id: In([...idsModelos]), excluido: false, habilitado: true },
    });
    const tecidos = await manager.find(Tecido, {
      where: { id: In([...idsTecidos]), excluido: false, desabilitado: false },
    });
    const aderecos = idsAderecos.size
      ? await manager.find(Adereco, {
          where: { id: In([...idsAderecos]), excluido: false, desabilitado: false },
        })
      : [];

    const catalogo: Catalogo = {
      modelos: new Map(modelos.map((m) => [m.id, m] as const)),
      tecidos: new Map(tecidos.map((t) => [t.id, t] as const)),
      aderecos: new Map(aderecos.map((a) => [a.id, a] as const)),
    };
    const indisponiveis = [
      ...[...idsModelos].filter((id) => !catalogo.modelos.has(id)),
      ...[...idsTecidos].filter((id) => !catalogo.tecidos.has(id)),
      ...[...idsAderecos].filter((id) => !catalogo.aderecos.has(id)),
    ];
    if (indisponiveis.length) {
      throw conflito('item_indisponivel', 'Modelo, tecido ou adereço indisponível', {
        ids: indisponiveis,
      });
    }
    return catalogo;
  }

  private validarPartes(pedido: PedidoValidado, catalogo: Catalogo): void {
    pedido.conjuntos.forEach((c, i) => {
      if (catalogo.modelos.get(c.cima.idModelo)?.parte !== ParteModelo.CIMA) {
        throw new BadRequestException(`conjuntos[${i}].cima.id_modelo inválido`);
      }
      if (catalogo.modelos.get(c.baixo.idModelo)?.parte !== ParteModelo.BAIXO) {
        throw new BadRequestException(`conjuntos[${i}].baixo.id_modelo inválido`);
      }
    });
  }

  // "Hoje" é a data do banco (CURRENT_DATE), como combinado.
  private async validarData(manager: EntityManager, data: string, diasMinimos: number): Promise<void> {
    const linhas: Array<{ minima: string }> = await manager.query(
      `SELECT to_char(CURRENT_DATE + $1::int, 'YYYY-MM-DD') AS minima`,
      [diasMinimos],
    );
    const { minima } = linhas[0];
    if (data < minima) {
      throw new BadRequestException(`data_entrega_prevista anterior ao mínimo (${minima})`);
    }
    if ((await manager.count(AgendaOcupado, { where: { data } })) > 0) {
      throw conflito('data_indisponivel', 'Data indisponível');
    }
  }

  private paraPreco(pedido: PedidoValidado, catalogo: Catalogo): ConjuntoParaPreco[] {
    return pedido.conjuntos.map((c) => {
      const cima = catalogo.modelos.get(c.cima.idModelo)!;
      const baixo = catalogo.modelos.get(c.baixo.idModelo)!;
      return {
        valorCima: cima.valor,
        valorBaixo: baixo.valor,
        metragemCima: cima.metragemMediaM,
        metragemBaixo: baixo.metragemMediaM,
        precoMetroTecido: catalogo.tecidos.get(c.idTecido)!.precoMetro,
        precosAderecos: [...c.cima.aderecos, ...c.baixo.aderecos].map(
          (a) => catalogo.aderecos.get(a.idAdereco)!.preco,
        ),
      };
    });
  }

  private async gravar(
    manager: EntityManager,
    user: Usuario,
    pedido: PedidoValidado,
    enderecoCompleto: EnderecoCompleto,
    cotacao: CotacaoFrete,
    precos: PrecoPedido,
    catalogo: Catalogo,
  ): Promise<PedidoCriado> {
    const endereco = await manager.save(Endereco, { ...enderecoCompleto });
    const salvo = await manager.save(Pedido, {
      cliente: user,
      endereco,
      status: StatusPedido.EM_ANALISE,
      dataEntregaPrevista: pedido.dataEntregaPrevista,
      telefone: pedido.telefone,
      precoEstimado: precos.total,
      precoFinal: null,
      modalidadeFrete: pedido.modalidadeFrete,
      precoFrete: cotacao.preco,
      prazoFreteDias: cotacao.prazo_frete_dias,
    });

    const conjuntos: PedidoCriado['conjuntos'] = [];
    for (const [i, c] of pedido.conjuntos.entries()) {
      const pecaCima = await manager.save(Peca, {
        modelo: catalogo.modelos.get(c.cima.idModelo)!,
        tamanho: c.cima.tamanho,
      });
      const pecaBaixo = await manager.save(Peca, {
        modelo: catalogo.modelos.get(c.baixo.idModelo)!,
        tamanho: c.baixo.tamanho,
      });
      const conjunto = await manager.save(Conjunto, {
        pedido: salvo,
        fotoCliente: null,
        pecaCima,
        pecaBaixo,
        tecido: catalogo.tecidos.get(c.idTecido)!,
        preco: precos.conjuntos[i],
        observacao: c.observacao,
      });

      // Uma linha por unidade de adereço aplicada.
      const aplicados = [
        ...c.cima.aderecos.map((a) => ({ peca: pecaCima, a })),
        ...c.baixo.aderecos.map((a) => ({ peca: pecaBaixo, a })),
      ];
      if (aplicados.length) {
        await manager.save(
          AderecoPeca,
          aplicados.map(({ peca, a }) => ({
            peca,
            adereco: catalogo.aderecos.get(a.idAdereco)!,
            coordenadaX: a.coordenadaX.toFixed(4),
            coordenadaY: a.coordenadaY.toFixed(4),
          })),
        );
      }
      conjuntos.push({ id: conjunto.id, preco: precos.conjuntos[i] });
    }

    await manager.save(HistoricoStatus, {
      pedido: salvo,
      status: StatusPedido.EM_ANALISE,
      motivo: null,
    });

    const numPedido =
      salvo.numPedido ?? (await manager.findOneByOrFail(Pedido, { id: salvo.id })).numPedido;
    return {
      id: salvo.id,
      num_pedido: numPedido,
      status: StatusPedido.EM_ANALISE,
      data_entrega_prevista: pedido.dataEntregaPrevista,
      modalidade_frete: pedido.modalidadeFrete,
      preco_frete: cotacao.preco,
      prazo_frete_dias: cotacao.prazo_frete_dias,
      preco_final: null,
      conjuntos,
    };
  }
}
