import { StatusPedido } from '../pedidos/entities/enums.js';

export const DASHBOARD_STATUS = [
  StatusPedido.EM_ANALISE,
  StatusPedido.ESPERANDO_1_PAG,
  StatusPedido.EM_PRODUCAO,
  StatusPedido.ESPERANDO_2_PAG,
  StatusPedido.ENVIADO,
  StatusPedido.CONCLUIDO,
] as const;

export class PedidosPorStatusDto implements Record<(typeof DASHBOARD_STATUS)[number], number> {
  em_analise!: number;
  esperando_1_pag!: number;
  em_producao!: number;
  esperando_2_pag!: number;
  enviado!: number;
  concluido!: number;
}

export class EstoqueBaixoItemDto {
  id!: string;
  tipo!: 'tecido' | 'adereco';
  nome!: string;
  foto_url!: string | null;
  quantidade_disponivel!: number;
  unidade_medida!: 'metros' | 'unidades';
}

export class ProximaEntregaDto {
  id!: string;
  numero_pedido!: number;
  nome_cliente!: string;
  modalidade_frete!: string;
  data_despacho!: string;
  data_entrega!: string;
}

export class DashboardDto {
  pedidosPorStatus!: PedidosPorStatusDto;
  estoqueBaixo!: EstoqueBaixoItemDto[];
  proximasEntregas!: ProximaEntregaDto[];
}
