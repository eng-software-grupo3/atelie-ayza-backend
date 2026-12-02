import { Controller, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiParam,
  ApiProduces,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { AdminGuard, JwtAuthGuard } from '../auth/auth.guards.js';
import { StatusPedido } from './entities/enums.js';
import {
  PedidoGestaoDetalheDto,
  PedidoGestaoPaginaDto,
  PedidoGestaoQueryDto,
  type PedidoGestaoQueryInput,
} from './pedidos.dto.js';
import { PedidosService } from './pedidos.service.js';

@ApiTags('gestao-pedidos')
@Controller('api/gestao/pedidos')
@UseGuards(JwtAuthGuard, AdminGuard)
@ApiBearerAuth()
@ApiProduces('application/json')
@ApiResponse({ status: 401, description: 'Não autenticado' })
@ApiResponse({ status: 403, description: 'Acesso restrito a administradores' })
export class PedidosAdminController {
  constructor(private readonly service: PedidosService) {}

  @Get()
  @ApiQuery({ name: 'status', required: false, enum: [...Object.values(StatusPedido), 'todos'] })
  @ApiQuery({ name: 'pagina', required: false, example: 1 })
  @ApiQuery({ name: 'limite', required: false, example: 10 })
  @ApiQuery({ name: 'ordem', required: false, enum: ['asc', 'desc'], example: 'desc' })
  @ApiOkResponse({ type: PedidoGestaoPaginaDto })
  @ApiResponse({ status: 400, description: 'Status, página, limite ou ordem inválidos' })
  listar(@Query() query: PedidoGestaoQueryInput) {
    return this.service.listarGestao(new PedidoGestaoQueryDto(query));
  }

  @Get(':id')
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: PedidoGestaoDetalheDto })
  @ApiResponse({ status: 404, description: 'Pedido não encontrado' })
  obterDetalhe(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.obterDetalheGestao(id);
  }
}
