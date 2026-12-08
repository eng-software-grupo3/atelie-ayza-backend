import { ApiProperty } from '@nestjs/swagger';

export class FotoClienteUploadDto {
  @ApiProperty({
    type: 'string',
    format: 'binary',
    description: 'JPG, PNG ou WebP, até 5 MiB',
  })
  foto!: string;
}

export class FotoClienteEnviadaDto {
  @ApiProperty({
    example: '0f8fad5b-d9cb-469f-a165-70867728950e.jpg',
    description:
      'Nome a enviar em conjuntos[].foto_cliente no POST /api/pedidos',
  })
  foto_cliente!: string;
}
