import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CatalogoModule } from '../catalogo/catalogo.module.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Pedido } from '../pedidos/entities/pedido.entity.js';
import { DashboardService } from './dashboard.service.js';

@Module({
  imports: [AuthModule, CatalogoModule, TypeOrmModule.forFeature([Pedido])],
  providers: [DashboardService],
  exports: [DashboardService],
})
export class DashboardModule {}
