import { StatusPedido } from '../../pedidos/entities/enums.js';
import { ApiProperty } from '@nestjs/swagger';

export const DASHBOARD_STATUS = [
  StatusPedido.EM_ANALISE,
  StatusPedido.ESPERANDO_1_PAG,
  StatusPedido.EM_PRODUCAO,
  StatusPedido.ESPERANDO_2_PAG,
  StatusPedido.ENVIADO,
  StatusPedido.CONCLUIDO,
] as const;

export class PedidosPorStatusDto implements Record<
  (typeof DASHBOARD_STATUS)[number],
  number
> {
  @ApiProperty({ type: Number })
  em_analise!: number;
  @ApiProperty({ type: Number })
  esperando_1_pag!: number;
  @ApiProperty({ type: Number })
  em_producao!: number;
  @ApiProperty({ type: Number })
  esperando_2_pag!: number;
  @ApiProperty({ type: Number })
  enviado!: number;
  @ApiProperty({ type: Number })
  concluido!: number;
}

export class EstoqueBaixoItemDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;
  @ApiProperty({ enum: ['tecido', 'adereco'] })
  tipo!: 'tecido' | 'adereco';
  @ApiProperty()
  nome!: string;
  @ApiProperty({ type: String, nullable: true })
  foto_url!: string | null;
  @ApiProperty({ type: Number })
  quantidade_disponivel!: number;
  @ApiProperty({ enum: ['metros', 'unidades'] })
  unidade_medida!: 'metros' | 'unidades';
}

export class ProximaEntregaDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;
  @ApiProperty({ type: Number })
  numero_pedido!: number;
  @ApiProperty()
  nome_cliente!: string;
  @ApiProperty()
  modalidade_frete!: string;
  @ApiProperty({ format: 'date', example: '2026-12-05' })
  data_despacho!: string;
  @ApiProperty({ format: 'date', example: '2026-12-07' })
  data_entrega!: string;
}

export class DashboardDto {
  @ApiProperty({ type: PedidosPorStatusDto })
  pedidosPorStatus!: PedidosPorStatusDto;
  @ApiProperty({ type: EstoqueBaixoItemDto, isArray: true })
  estoqueBaixo!: EstoqueBaixoItemDto[];
  @ApiProperty({ type: ProximaEntregaDto, isArray: true })
  proximasEntregas!: ProximaEntregaDto[];
}
