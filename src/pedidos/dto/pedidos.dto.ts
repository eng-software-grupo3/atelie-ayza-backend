import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { ParteModelo } from '../../catalogo/entities/modelo.entity.js';
import { ModalidadeFrete, StatusPedido, Tamanho } from './../entities/enums.js';
import type { Endereco } from '../../pessoas/entities/endereco.entity.js';
import type { AderecoPeca } from './../entities/adereco-peca.entity.js';
import type { Conjunto } from './../entities/conjunto.entity.js';
import type { HistoricoStatus } from './../entities/historico-status.entity.js';
import type { Pedido } from './../entities/pedido.entity.js';
import type { Peca } from './../entities/peca.entity.js';
import type { Usuario } from '../../pessoas/entities/usuario.entity.js';

export class PedidoGestaoQueryDto {
  @ApiPropertyOptional({
    type: String,
    enum: [...Object.values(StatusPedido), 'todos'],
    description:
      'Filtra pelo status do pedido; use "todos" ou omita para não filtrar.',
  })
  @Transform(({ value }) => {
    if (typeof value !== 'string') return value;
    return value === '' ? undefined : value.toLowerCase();
  })
  @IsOptional()
  @IsIn([...Object.values(StatusPedido), 'todos'])
  status?: StatusPedido | 'todos';

  @ApiPropertyOptional({
    type: Number,
    minimum: 1,
    default: 1,
    description: 'Número da página (inteiro maior que zero).',
  })
  @Transform(({ value }) => (value === '' ? 1 : Number(value)))
  @IsInt()
  @Min(1)
  pagina = 1;

  @ApiPropertyOptional({
    type: Number,
    minimum: 1,
    maximum: 100,
    default: 10,
    description: 'Quantidade de pedidos por página (de 1 a 100).',
  })
  @Transform(({ value }) => (value === '' ? 10 : Number(value)))
  @IsInt()
  @Min(1)
  @Max(100)
  limite = 10;

  @ApiPropertyOptional({
    type: String,
    enum: ['asc', 'desc'],
    default: 'desc',
    description: 'Ordenação por data do pedido e número do pedido.',
  })
  @Transform(({ value }) => {
    if (typeof value !== 'string') return value;
    return value === '' ? 'DESC' : value.toUpperCase();
  })
  @IsIn(['ASC', 'DESC'])
  ordem: 'ASC' | 'DESC' = 'DESC';
}

export class AderecoAplicadoDto {
  @ApiProperty({ format: 'uuid' })
  id_adereco!: string;
  @ApiProperty({
    type: Number,
    minimum: 0,
    maximum: 1,
    example: 0.25,
    description: 'Proporção da imagem, até 4 casas',
  })
  coordenada_x!: number;
  @ApiProperty({
    type: Number,
    minimum: 0,
    maximum: 1,
    example: 0.4,
    description: 'Proporção da imagem, até 4 casas',
  })
  coordenada_y!: number;
}

export class PecaPedidoDto {
  @ApiProperty({ format: 'uuid' })
  id_modelo!: string;
  @ApiProperty({ enum: Tamanho })
  tamanho!: Tamanho;
  @ApiPropertyOptional({
    type: AderecoAplicadoDto,
    isArray: true,
    description: 'Um item por unidade aplicada (máx. 30)',
  })
  aderecos?: AderecoAplicadoDto[];
}

export class ConjuntoPedidoDto {
  @ApiProperty({ format: 'uuid' })
  id_tecido!: string;
  @ApiPropertyOptional({ maxLength: 500 })
  observacao?: string;
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '0f8fad5b-d9cb-469f-a165-70867728950e.jpg',
    description:
      'Nome devolvido por POST /api/pedidos/fotos. Só vale se a foto foi enviada pelo próprio usuário',
  })
  foto_cliente?: string | null;
  @ApiProperty({ type: PecaPedidoDto })
  cima!: PecaPedidoDto;
  @ApiProperty({ type: PecaPedidoDto })
  baixo!: PecaPedidoDto;
}

export class EnderecoPedidoDto {
  @ApiProperty({
    example: '58400100',
    description: '8 dígitos, hífen aceito. Cidade e estado vêm do ViaCEP',
  })
  cep!: string;
  @ApiProperty({
    example: '10',
    maxLength: 20,
    description: 'Use S/N para endereço sem número',
  })
  numero!: string;
  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 250 })
  complemento?: string | null;
  @ApiPropertyOptional({
    maxLength: 150,
    description:
      'Obrigatória só quando o ViaCEP não traz a rua (CEP único da cidade)',
  })
  rua?: string;
  @ApiPropertyOptional({
    maxLength: 100,
    description: 'Obrigatório só quando o ViaCEP não traz o bairro',
  })
  bairro?: string;
}

export class CriarPedidoDto {
  @ApiProperty({
    example: '83999990000',
    description: 'DDD + número (10 ou 11 dígitos); pontuação é removida',
  })
  telefone!: string;
  @ApiProperty({ type: EnderecoPedidoDto })
  endereco!: EnderecoPedidoDto;
  @ApiProperty({ enum: ModalidadeFrete })
  modalidade_frete!: ModalidadeFrete;
  @ApiProperty({ example: '2026-11-27', description: 'YYYY-MM-DD' })
  data_entrega_prevista!: string;
  @ApiProperty({
    type: ConjuntoPedidoDto,
    isArray: true,
    minItems: 1,
    maxItems: 6,
  })
  conjuntos!: ConjuntoPedidoDto[];
}

export class ConjuntoCriadoDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;
  @ApiProperty({ type: Number })
  preco!: number;
}

export class PedidoCriadoDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;
  @ApiProperty({ type: Number })
  num_pedido!: number;
  @ApiProperty({ enum: StatusPedido })
  status!: StatusPedido;
  @ApiProperty({ example: '2026-11-27' })
  data_entrega_prevista!: string;
  @ApiProperty({ enum: ModalidadeFrete })
  modalidade_frete!: ModalidadeFrete;
  @ApiProperty({ type: Number })
  preco_frete!: number;
  @ApiProperty({ type: Number })
  prazo_frete_dias!: number;
  @ApiProperty({ type: Number, nullable: true })
  preco_final!: number | null;
  @ApiProperty({ type: ConjuntoCriadoDto, isArray: true })
  conjuntos!: ConjuntoCriadoDto[];
}

export class PedidoListaDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;
  @ApiProperty({ type: Number })
  num_pedido!: number;
  @ApiProperty({ enum: StatusPedido })
  status!: StatusPedido;
  @ApiProperty({ type: String, format: 'date-time' })
  data_pedido!: Date;
  @ApiProperty({ type: String, format: 'date' })
  data_entrega_prevista!: string;
  @ApiProperty({ type: Number, nullable: true })
  preco_final!: number | null;
  @ApiProperty({ type: Number })
  preco_frete!: number;
  @ApiProperty({ enum: ModalidadeFrete })
  modalidade_frete!: ModalidadeFrete;
  @ApiProperty({ type: Number, nullable: true })
  valor_parcela_1!: number | null;
  @ApiProperty({ type: Number, nullable: true })
  valor_parcela_2!: number | null;
  @ApiProperty({ type: String, nullable: true })
  motivo_recusa_cancelamento!: string | null;
}

export class EnderecoDetalhePedidoDto {
  @ApiProperty() rua!: string;
  @ApiProperty() numero!: string;
  @ApiProperty({ type: String, nullable: true }) complemento!: string | null;
  @ApiProperty() bairro!: string;
  @ApiProperty() cidade!: string;
  @ApiProperty() estado!: string;
  @ApiProperty() cep!: string;

  constructor(endereco: Endereco) {
    this.rua = endereco.rua;
    this.numero = endereco.numero;
    this.complemento = endereco.complemento;
    this.bairro = endereco.bairro;
    this.cidade = endereco.cidade;
    this.estado = endereco.estado;
    this.cep = endereco.cep;
  }
}

export class AderecoDetalhePedidoDto {
  @ApiProperty({ format: 'uuid' }) id_adereco!: string;
  @ApiProperty() nome!: string;
  @ApiProperty({ type: Number }) coordenada_x!: number;
  @ApiProperty({ type: Number }) coordenada_y!: number;
}

export class PecaDetalhePedidoDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) id_modelo!: string;
  @ApiProperty() modelo!: string;
  @ApiProperty({ enum: ParteModelo }) parte!: ParteModelo;
  @ApiProperty({ enum: Tamanho }) tamanho!: Tamanho;
  @ApiProperty({ type: AderecoDetalhePedidoDto, isArray: true })
  aderecos!: AderecoDetalhePedidoDto[];
}

export class ConjuntoDetalhePedidoDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) id_tecido!: string;
  @ApiProperty() tecido!: string;
  @ApiProperty({ type: Number }) preco!: number;
  @ApiProperty({ type: String, nullable: true }) observacao!: string | null;
  @ApiProperty({ type: String, nullable: true }) foto_cliente!: string | null;
  @ApiProperty({ type: PecaDetalhePedidoDto }) cima!: PecaDetalhePedidoDto;
  @ApiProperty({ type: PecaDetalhePedidoDto }) baixo!: PecaDetalhePedidoDto;
}

export class HistoricoPedidoDto {
  @ApiProperty({ enum: StatusPedido }) status!: StatusPedido;
  @ApiProperty({ type: String, format: 'date-time' }) data_mudanca!: Date;
  @ApiProperty({ type: String, nullable: true }) motivo!: string | null;

  constructor(historico: HistoricoStatus) {
    this.status = historico.status;
    this.data_mudanca = historico.dataMudanca;
    this.motivo = historico.motivo;
  }
}

export class PedidoDetalheDto extends PedidoListaDto {
  @ApiProperty({ type: EnderecoDetalhePedidoDto })
  endereco!: EnderecoDetalhePedidoDto;
  @ApiProperty({ type: Number }) prazo_frete_dias!: number;
  @ApiProperty({ type: ConjuntoDetalhePedidoDto, isArray: true })
  conjuntos!: ConjuntoDetalhePedidoDto[];
  @ApiProperty({ type: HistoricoPedidoDto, isArray: true })
  historico!: HistoricoPedidoDto[];
}

export class PedidoGestaoClienteDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() nome!: string;
  @ApiProperty({ type: String, nullable: true }) email!: string | null;
  @ApiProperty({ type: String, nullable: true }) foto_url!: string | null;

  constructor(cliente: Usuario) {
    this.id = cliente.id;
    this.nome = cliente.nome;
    this.email = cliente.email;
    this.foto_url = cliente.fotoUrl;
  }
}

export class PedidoGestaoListaDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ type: Number }) num_pedido!: number;
  @ApiProperty({ enum: StatusPedido }) status!: StatusPedido;
  @ApiProperty({ type: String, format: 'date-time' }) data_pedido!: Date;
  @ApiProperty({ type: String, format: 'date' }) data_entrega_prevista!: string;
  @ApiProperty({ type: Number, nullable: true }) preco_final!: number | null;
  @ApiProperty({ type: Number }) preco_estimado!: number;
  @ApiProperty({ type: PedidoGestaoClienteDto })
  cliente!: PedidoGestaoClienteDto;

  constructor(pedido: Pedido) {
    this.id = pedido.id;
    this.num_pedido = pedido.numPedido;
    this.status = pedido.status;
    this.data_pedido = pedido.dataPedido;
    this.data_entrega_prevista = pedido.dataEntregaPrevista;
    this.preco_final = pedido.precoFinal;
    this.preco_estimado = pedido.precoEstimado;
    this.cliente = new PedidoGestaoClienteDto(pedido.cliente);
  }
}

export class PedidoGestaoPaginaDto {
  @ApiProperty({ type: PedidoGestaoListaDto, isArray: true })
  dados!: PedidoGestaoListaDto[];
  @ApiProperty({ type: Number }) pagina!: number;
  @ApiProperty({ type: Number }) limite!: number;
  @ApiProperty({ type: Number }) total!: number;
  @ApiProperty({ type: Number }) total_paginas!: number;

  constructor(
    pedidos: Pedido[],
    pagina: number,
    limite: number,
    total: number,
  ) {
    this.dados = pedidos.map((pedido) => new PedidoGestaoListaDto(pedido));
    this.pagina = pagina;
    this.limite = limite;
    this.total = total;
    this.total_paginas = Math.ceil(total / limite);
  }
}

export class FreteDetalhePedidoDto {
  @ApiProperty({ enum: ModalidadeFrete }) modalidade!: ModalidadeFrete;
  @ApiProperty({ type: Number }) preco!: number;
  @ApiProperty({ type: Number }) prazo_dias!: number;

  constructor(pedido: Pedido) {
    this.modalidade = pedido.modalidadeFrete;
    this.preco = pedido.precoFrete;
    this.prazo_dias = pedido.prazoFreteDias;
  }
}

export class TecidoDetalhePedidoDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() nome!: string;
  @ApiProperty({ type: String, nullable: true }) foto!: string | null;
  @ApiProperty({ type: Number, nullable: true }) largura_cm!: number | null;

  constructor(conjunto: Conjunto) {
    this.id = conjunto.tecido.id;
    this.nome = conjunto.tecido.nome;
    this.foto = conjunto.tecido.foto;
    this.largura_cm = conjunto.tecido.larguraCm;
  }
}

export class ModeloDetalhePedidoDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() nome!: string;
  @ApiProperty({ enum: ParteModelo }) parte!: ParteModelo;
  @ApiProperty({ type: String }) svg_url!: string;

  constructor(peca: Peca) {
    this.id = peca.modelo.id;
    this.nome = peca.modelo.nome;
    this.parte = peca.modelo.parte;
    this.svg_url = peca.modelo.svgUrl;
  }
}

export class AderecoGestaoDetalhePedidoDto {
  @ApiProperty({ format: 'uuid' }) id_adereco!: string;
  @ApiProperty() nome!: string;
  @ApiProperty({ type: String, nullable: true }) foto!: string | null;
  @ApiProperty({ type: Number }) coordenada_x!: number;
  @ApiProperty({ type: Number }) coordenada_y!: number;

  constructor(aplicacao: AderecoPeca) {
    this.id_adereco = aplicacao.adereco.id;
    this.nome = aplicacao.adereco.nome;
    this.foto = aplicacao.adereco.foto;
    this.coordenada_x = Number(aplicacao.coordenadaX);
    this.coordenada_y = Number(aplicacao.coordenadaY);
  }
}

export class PecaGestaoDetalhePedidoDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: Tamanho }) tamanho!: Tamanho;
  @ApiProperty({ type: ModeloDetalhePedidoDto })
  modelo!: ModeloDetalhePedidoDto;
  @ApiProperty({ type: AderecoGestaoDetalhePedidoDto, isArray: true })
  aderecos!: AderecoGestaoDetalhePedidoDto[];

  constructor(peca: Peca) {
    this.id = peca.id;
    this.tamanho = peca.tamanho;
    this.modelo = new ModeloDetalhePedidoDto(peca);
    this.aderecos = peca.adereco.map(
      (aplicacao) => new AderecoGestaoDetalhePedidoDto(aplicacao),
    );
  }
}

export class ConjuntoGestaoDetalhePedidoDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ type: TecidoDetalhePedidoDto })
  tecido!: TecidoDetalhePedidoDto;
  @ApiProperty({ type: Number }) preco!: number;
  @ApiProperty({ type: String, nullable: true }) observacao!: string | null;
  @ApiProperty({ type: String, nullable: true }) foto_cliente!: string | null;
  @ApiProperty({ type: PecaGestaoDetalhePedidoDto })
  cima!: PecaGestaoDetalhePedidoDto;
  @ApiProperty({ type: PecaGestaoDetalhePedidoDto })
  baixo!: PecaGestaoDetalhePedidoDto;

  constructor(conjunto: Conjunto) {
    this.id = conjunto.id;
    this.tecido = new TecidoDetalhePedidoDto(conjunto);
    this.preco = conjunto.preco;
    this.observacao = conjunto.observacao;
    this.foto_cliente = conjunto.fotoCliente;
    this.cima = new PecaGestaoDetalhePedidoDto(conjunto.pecaCima);
    this.baixo = new PecaGestaoDetalhePedidoDto(conjunto.pecaBaixo);
  }
}

export class PedidoGestaoDetalheDto extends PedidoGestaoListaDto {
  @ApiProperty() telefone!: string;
  @ApiProperty({ type: EnderecoDetalhePedidoDto })
  endereco!: EnderecoDetalhePedidoDto;
  @ApiProperty({ type: FreteDetalhePedidoDto }) frete!: FreteDetalhePedidoDto;
  @ApiProperty({ type: ConjuntoGestaoDetalhePedidoDto, isArray: true })
  conjuntos!: ConjuntoGestaoDetalhePedidoDto[];
  @ApiProperty({ type: HistoricoPedidoDto, isArray: true })
  historico!: HistoricoPedidoDto[];
  @ApiProperty({ type: String, nullable: true }) motivo_recusa_cancelamento!:
    string | null;

  constructor(pedido: Pedido) {
    super(pedido);
    this.telefone = pedido.telefone;
    this.endereco = new EnderecoDetalhePedidoDto(pedido.endereco);
    this.frete = new FreteDetalhePedidoDto(pedido);
    this.conjuntos = pedido.conjuntos.map(
      (conjunto) => new ConjuntoGestaoDetalhePedidoDto(conjunto),
    );
    this.historico = [...pedido.historico]
      .sort((a, b) => a.dataMudanca.getTime() - b.dataMudanca.getTime())
      .map((item) => new HistoricoPedidoDto(item));
    this.motivo_recusa_cancelamento = pedido.motivoRecusaCancelamento;
  }
}

export class RecusarPedidoDto {
  @ApiProperty({ type: String, minLength: 1, maxLength: 500 })
  motivo!: string;
}

export class CancelarPedidoDto extends RecusarPedidoDto {
  @ApiProperty({
    type: Boolean,
    enum: [true],
    description: 'Confirmação explícita do cancelamento',
  })
  confirmado!: boolean;
}

export class PedidoAcaoDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: StatusPedido }) status!: StatusPedido;
  @ApiProperty({ type: Number, nullable: true }) preco_final!: number | null;
  @ApiProperty({ type: Number, nullable: true }) valor_parcela_1!:
    number | null;
  @ApiProperty({ type: Number, nullable: true }) valor_parcela_2!:
    number | null;
  @ApiProperty({ type: String, nullable: true }) motivo_recusa_cancelamento!:
    string | null;
}

export class PedidoCanceladoDto extends PedidoAcaoDto {
  @ApiProperty({
    description: 'Texto para a gestora comunicar o cancelamento pelo WhatsApp',
  })
  mensagemWhatsApp!: string;
}
