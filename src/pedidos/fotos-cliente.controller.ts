import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { createReadStream } from 'node:fs';
import { CurrentUser, JwtAuthGuard } from '../auth/auth.guards.js';
import { Usuario } from '../pessoas/entities/usuario.entity.js';
import {
  FotoClienteEnviadaDto,
  FotoClienteUploadDto,
} from './dto/fotos-cliente.dto.js';
import {
  MAX_FOTO_BYTES,
  FotosClienteService,
} from './fotos-cliente.service.js';
import type { FotoUpload } from './fotos-cliente.service.js';
import { PedidosService } from './pedidos.service.js';

@ApiTags('pedidos')
@Controller('api/pedidos')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Não autenticado' })
export class FotosClienteController {
  constructor(
    private readonly fotos: FotosClienteService,
    private readonly pedidos: PedidosService,
  ) {}

  @Post('fotos')
  @UseInterceptors(
    FileInterceptor('foto', { limits: { fileSize: MAX_FOTO_BYTES } }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: FotoClienteUploadDto })
  @ApiCreatedResponse({ type: FotoClienteEnviadaDto })
  @ApiResponse({ status: 400, description: 'Foto ausente' })
  @ApiResponse({ status: 413, description: 'Foto maior que 5 MiB' })
  @ApiResponse({
    status: 415,
    description: 'Formato não suportado (use JPG, PNG ou WebP)',
  })
  async enviar(
    @CurrentUser() user: Usuario,
    @UploadedFile() arquivo?: FotoUpload,
  ): Promise<FotoClienteEnviadaDto> {
    return { foto_cliente: await this.fotos.salvar(user.id, arquivo) };
  }

  @Get(':idPedido/conjuntos/:idConjunto/foto')
  @ApiOkResponse({
    description:
      'Imagem (JPG, PNG ou WebP). Só o dono do pedido e a gestora recebem',
  })
  @ApiResponse({ status: 400, description: 'Id inválido' })
  @ApiResponse({
    status: 404,
    description: 'Foto inexistente ou sem permissão',
  })
  async baixar(
    @CurrentUser() user: Usuario,
    @Param('idPedido', new ParseUUIDPipe()) idPedido: string,
    @Param('idConjunto', new ParseUUIDPipe()) idConjunto: string,
    @Res({ passthrough: true }) resposta: Response,
  ): Promise<StreamableFile> {
    const { caminho, tipo } = await this.pedidos.obterFoto(
      user,
      idPedido,
      idConjunto,
    );
    // Dado pessoal (RNF/LEG-05): sem cache em navegador ou proxy.
    resposta.set({
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(createReadStream(caminho), { type: tipo });
  }
}
