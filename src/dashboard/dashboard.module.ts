import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CatalogoModule } from '../catalogo/catalogo.module.js';

@Module({
  imports: [AuthModule, CatalogoModule],
})
export class DashboardModule {}
