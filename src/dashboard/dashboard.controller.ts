import { Controller, Get, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiProduces,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { AdminGuard, JwtAuthGuard } from '../auth/auth.guards.js';
import { DashboardDto } from './dto/dashboard.dto.js';
import { DashboardService } from './dashboard.service.js';

@ApiTags('gestao-dashboard')
@Controller('api/gestao/dashboard')
@UseGuards(JwtAuthGuard, AdminGuard)
@ApiBearerAuth()
@ApiProduces('application/json')
@ApiResponse({ status: 401, description: 'Não autenticado' })
@ApiResponse({ status: 403, description: 'Acesso restrito a administradores' })
export class DashboardController {
  constructor(private readonly service: DashboardService) {}

  @Get()
  @ApiOkResponse({ type: DashboardDto })
  async resumo(): Promise<DashboardDto> {
    const { pedidosPorStatus, estoqueBaixo, proximasEntregas } =
      await this.service.resumo();
    return { pedidosPorStatus, estoqueBaixo, proximasEntregas };
  }
}
