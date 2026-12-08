import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule, TypeOrmModuleOptions } from '@nestjs/typeorm';
import databaseConfig from './config/database.config.js';
import { CatalogoModule } from './catalogo/catalogo.module.js';
import { PessoasModule } from './pessoas/pessoas.module.js';
import { AgendaModule } from './agenda/agenda.module.js';
import { PedidosModule } from './pedidos/pedidos.module.js';
import { EstoqueModule } from './estoque/estoque.module.js';
import { AuthModule } from './auth/auth.module.js';
import { DashboardModule } from './dashboard/dashboard.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [databaseConfig],
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        ...configService.get<TypeOrmModuleOptions>('database'),
        autoLoadEntities: true,
      }),
    }),
    CatalogoModule,
    DashboardModule,
    PessoasModule,
    AgendaModule,
    PedidosModule,
    EstoqueModule,
    AuthModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
