import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { PedidosService } from './pedidos.service.js';

const NOME = '00000000-0000-4000-8000-0000000000b1.png';
const ID_PEDIDO = '00000000-0000-4000-8000-0000000000c1';
const ID_CONJUNTO = '00000000-0000-4000-8000-0000000000c2';
const dono = { id: '00000000-0000-4000-8000-0000000000d1', isAdmin: false };
const outro = { id: '00000000-0000-4000-8000-0000000000d2', isAdmin: false };
const gestora = { id: '00000000-0000-4000-8000-0000000000d3', isAdmin: true };

function setup(
  conjunto: unknown = {
    fotoCliente: NOME,
    pedido: { cliente: { id: dono.id } },
  },
  caminho: string | null = '/storage/foto.png',
) {
  const findOne = vi.fn(async () => conjunto);
  const dataSource = { getRepository: vi.fn(() => ({ findOne })) };
  const fotos = { caminho: vi.fn(async () => caminho ?? undefined) };
  const service = new PedidosService(
    dataSource as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    fotos as never,
  );
  return { service, findOne, fotos };
}

describe('PedidosService.obterFoto', () => {
  it('o dono do pedido recebe o caminho e o tipo da foto', async () => {
    const { service, findOne, fotos } = setup();
    expect(
      await service.obterFoto(dono as never, ID_PEDIDO, ID_CONJUNTO),
    ).toEqual({
      caminho: '/storage/foto.png',
      tipo: 'image/png',
    });
    expect(findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: ID_CONJUNTO, pedido: { id: ID_PEDIDO } },
      }),
    );
    expect(fotos.caminho).toHaveBeenCalledWith(dono.id, NOME);
  });

  it('a gestora recebe a foto, que é procurada na pasta do dono do pedido', async () => {
    const { service, fotos } = setup();
    await service.obterFoto(gestora as never, ID_PEDIDO, ID_CONJUNTO);
    expect(fotos.caminho).toHaveBeenCalledWith(dono.id, NOME);
  });

  it('outro usuário recebe 404, sem consultar o arquivo', async () => {
    const { service, fotos } = setup();
    await expect(
      service.obterFoto(outro as never, ID_PEDIDO, ID_CONJUNTO),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(fotos.caminho).not.toHaveBeenCalled();
  });

  it('pedido ou conjunto inexistente devolve 404', async () => {
    const { service } = setup(null);
    await expect(
      service.obterFoto(dono as never, ID_PEDIDO, ID_CONJUNTO),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('conjunto sem foto devolve 404', async () => {
    const { service } = setup({
      fotoCliente: null,
      pedido: { cliente: { id: dono.id } },
    });
    await expect(
      service.obterFoto(dono as never, ID_PEDIDO, ID_CONJUNTO),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('arquivo que sumiu do disco devolve 404', async () => {
    const { service } = setup(undefined, null);
    await expect(
      service.obterFoto(dono as never, ID_PEDIDO, ID_CONJUNTO),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
