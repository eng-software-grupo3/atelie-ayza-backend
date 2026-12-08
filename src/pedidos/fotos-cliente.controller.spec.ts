import { StreamableFile } from '@nestjs/common';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { AdminGuard, JwtAuthGuard } from '../auth/auth.guards.js';
import { FotosClienteController } from './fotos-cliente.controller.js';

const ID_PEDIDO = '00000000-0000-4000-8000-0000000000c1';
const ID_CONJUNTO = '00000000-0000-4000-8000-0000000000c2';

describe('FotosClienteController', () => {
  const fotos = { salvar: vi.fn() };
  const pedidos = { obterFoto: vi.fn() };
  const controller = new FotosClienteController(
    fotos as never,
    pedidos as never,
  );
  const user = { id: 'u1' };

  it('enviar devolve o nome da foto salva para o usuário autenticado', async () => {
    fotos.salvar.mockResolvedValue('abc.png');
    const arquivo = { buffer: Buffer.from('x'), size: 1 };

    expect(await controller.enviar(user as never, arquivo)).toEqual({
      foto_cliente: 'abc.png',
    });
    expect(fotos.salvar).toHaveBeenCalledWith('u1', arquivo);
  });

  it('baixar devolve o arquivo com cabeçalhos privados', async () => {
    const pasta = await mkdtemp(join(tmpdir(), 'foto-controller-'));
    const caminho = join(pasta, 'a.png');
    await writeFile(caminho, Buffer.from([1, 2, 3]));
    pedidos.obterFoto.mockResolvedValue({ caminho, tipo: 'image/png' });
    const resposta = { set: vi.fn() };

    const resultado = await controller.baixar(
      user as never,
      ID_PEDIDO,
      ID_CONJUNTO,
      resposta as never,
    );

    expect(resultado).toBeInstanceOf(StreamableFile);
    expect(pedidos.obterFoto).toHaveBeenCalledWith(
      user,
      ID_PEDIDO,
      ID_CONJUNTO,
    );
    expect(resposta.set).toHaveBeenCalledWith(
      expect.objectContaining({
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      }),
    );
    // Fecha o arquivo antes de apagar a pasta (no Windows, arquivo aberto não é apagado).
    await new Promise<void>((resolver) => {
      const fluxo = resultado.getStream();
      fluxo.on('close', () => resolver());
      fluxo.destroy();
    });
    await rm(pasta, { recursive: true, force: true });
  });

  it('exige usuário autenticado, mas não administradora', () => {
    const guards = Reflect.getMetadata(
      '__guards__',
      FotosClienteController,
    ) as unknown[];
    expect(guards).toContain(JwtAuthGuard);
    expect(guards).not.toContain(AdminGuard);
  });
});
