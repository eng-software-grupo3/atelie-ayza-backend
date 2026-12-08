import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AderecoService } from '../catalogo/adereco/adereco.service.js';
import { TecidoService } from '../catalogo/tecido/tecido.service.js';
import { Pedido } from '../pedidos/entities/pedido.entity.js';
import { StatusPedido } from '../pedidos/entities/enums.js';
import { dashboardStockThresholds } from './dashboard.config.js';
import {
  DASHBOARD_STATUS,
  DashboardDto,
  EstoqueBaixoItemDto,
} from './dto/dashboard.dto.js';

interface AdminStockRow {
  id: string;
  nome: string;
  foto: string | null;
  quantidade: number;
  desabilitado: boolean;
}

function adminRows(rows: unknown): AdminStockRow[] {
  return rows as AdminStockRow[];
}

@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(Pedido) private readonly pedidos: Repository<Pedido>,
    private readonly tecidos: TecidoService,
    private readonly aderecos: AderecoService,
    private readonly config: ConfigService,
  ) {}

  async resumo(): Promise<DashboardDto> {
    const thresholds = dashboardStockThresholds((key) =>
      this.config.get<string>(key),
    );
    const [grouped, tecidoRows, aderecoRows, entregas] = await Promise.all([
      this.pedidos
        .createQueryBuilder('pedido')
        .select('pedido.status', 'status')
        .addSelect('COUNT(*)', 'total')
        .where('pedido.status IN (:...statuses)', {
          statuses: DASHBOARD_STATUS,
        })
        .groupBy('pedido.status')
        .getRawMany<{ status: StatusPedido; total: string }>(),
      this.tecidos.list(true).then(adminRows),
      this.aderecos.list(true).then(adminRows),
      this.pedidos
        .createQueryBuilder('pedido')
        .leftJoin('pedido.cliente', 'cliente')
        .select('pedido.id', 'id')
        .addSelect('pedido.numPedido', 'numero_pedido')
        .addSelect('cliente.nome', 'nome_cliente')
        .addSelect('pedido.modalidadeFrete', 'modalidade_frete')
        // to_char mantém o contrato YYYY-MM-DD, como em PedidosService e
        // DatasDisponiveisService: o driver pg devolveria um Date e o JSON sairia
        // como timestamp ISO.
        .addSelect(
          "to_char(pedido.dataEntregaPrevista, 'YYYY-MM-DD')",
          'data_entrega',
        )
        .addSelect(
          "to_char(pedido.dataEntregaPrevista - pedido.prazoFreteDias, 'YYYY-MM-DD')",
          'data_despacho',
        )
        .where(
          'pedido.dataEntregaPrevista BETWEEN CURRENT_DATE AND CURRENT_DATE + 6',
        )
        .andWhere('pedido.status IN (:...statuses)', {
          statuses: [
            StatusPedido.EM_ANALISE,
            StatusPedido.ESPERANDO_1_PAG,
            StatusPedido.EM_PRODUCAO,
            StatusPedido.ESPERANDO_2_PAG,
          ],
        })
        .orderBy('pedido.dataEntregaPrevista', 'ASC')
        .addOrderBy('pedido.numPedido', 'ASC')
        .getRawMany(),
    ]);

    const counts = Object.fromEntries(
      DASHBOARD_STATUS.map((status) => [status, 0]),
    ) as Record<(typeof DASHBOARD_STATUS)[number], number>;
    for (const row of grouped)
      counts[row.status as (typeof DASHBOARD_STATUS)[number]] = Number(
        row.total,
      );
    const estoqueBaixo: EstoqueBaixoItemDto[] = [
      ...tecidoRows
        .filter(
          (row) =>
            !row.desabilitado && row.quantidade < thresholds.tecidoMetros,
        )
        .map((row) => ({
          id: row.id,
          tipo: 'tecido' as const,
          nome: row.nome,
          foto_url: row.foto,
          quantidade_disponivel: Number(row.quantidade),
          unidade_medida: 'metros' as const,
        })),
      ...aderecoRows
        .filter(
          (row) =>
            !row.desabilitado && row.quantidade < thresholds.aderecoUnidades,
        )
        .map((row) => ({
          id: row.id,
          tipo: 'adereco' as const,
          nome: row.nome,
          foto_url: row.foto,
          quantidade_disponivel: Number(row.quantidade),
          unidade_medida: 'unidades' as const,
        })),
    ];
    return {
      pedidosPorStatus: counts,
      estoqueBaixo,
      proximasEntregas: entregas,
    };
  }
}
