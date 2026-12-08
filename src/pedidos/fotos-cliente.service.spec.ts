import {
  BadRequestException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  FotosClienteService,
  MAX_FOTO_BYTES,
  NOME_FOTO,
  tipoMime,
} from './fotos-cliente.service.js';

const USUARIO_A = '00000000-0000-4000-8000-0000000000f1';
const USUARIO_B = '00000000-0000-4000-8000-0000000000f2';

const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);
const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
const webp = Buffer.concat([
  Buffer.from('RIFF'),
  Buffer.from([0, 0, 0, 0]),
  Buffer.from('WEBP'),
]);
const upload = (buffer: Buffer) => ({ buffer, size: buffer.length });

describe('FotosClienteService', () => {
  let pasta: string;
  const service = new FotosClienteService();

  beforeEach(async () => {
    pasta = await mkdtemp(join(tmpdir(), 'fotos-cliente-'));
    process.env.FOTOS_CLIENTE_DIR = pasta;
  });

  afterEach(async () => {
    delete process.env.FOTOS_CLIENTE_DIR;
    await rm(pasta, { recursive: true, force: true });
  });

  it('salva o arquivo na pasta do usuário e devolve o nome gerado', async () => {
    const nome = await service.salvar(USUARIO_A, upload(png));
    expect(nome).toMatch(NOME_FOTO);
    expect(nome.endsWith('.png')).toBe(true);
    expect(await readFile(join(pasta, USUARIO_A, nome))).toEqual(png);
  });

  it.each([
    ['jpg', jpg],
    ['webp', webp],
  ])('detecta %s pelos primeiros bytes', async (extensao, buffer) => {
    expect(
      (await service.salvar(USUARIO_A, upload(buffer))).endsWith(
        `.${extensao}`,
      ),
    ).toBe(true);
  });

  it('cada envio gera um nome diferente', async () => {
    const a = await service.salvar(USUARIO_A, upload(png));
    const b = await service.salvar(USUARIO_A, upload(png));
    expect(a).not.toBe(b);
  });

  it('rejeita arquivo acima de 5 MiB', async () => {
    await expect(
      service.salvar(USUARIO_A, { buffer: png, size: MAX_FOTO_BYTES + 1 }),
    ).rejects.toBeInstanceOf(PayloadTooLargeException);
  });

  it('rejeita formato que não é JPG, PNG ou WebP', async () => {
    await expect(
      service.salvar(USUARIO_A, upload(Buffer.from('não sou uma imagem'))),
    ).rejects.toBeInstanceOf(UnsupportedMediaTypeException);
  });

  it('rejeita envio sem arquivo', async () => {
    await expect(service.salvar(USUARIO_A, undefined)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('rejeita id de usuário fora do formato de UUID', async () => {
    await expect(service.salvar('../fora', upload(png))).rejects.toThrow(
      'id de usuário inválido',
    );
  });

  describe('caminho', () => {
    it('devolve o caminho do arquivo do próprio usuário', async () => {
      const nome = await service.salvar(USUARIO_A, upload(png));
      expect(await service.caminho(USUARIO_A, nome)).toBe(
        join(pasta, USUARIO_A, nome),
      );
    });

    it('não devolve a foto de outro usuário', async () => {
      const nome = await service.salvar(USUARIO_A, upload(png));
      expect(await service.caminho(USUARIO_B, nome)).toBeUndefined();
    });

    it('nome válido de arquivo inexistente devolve undefined', async () => {
      expect(
        await service.caminho(
          USUARIO_A,
          '00000000-0000-4000-8000-000000000000.png',
        ),
      ).toBeUndefined();
    });

    it.each([
      '../x.png',
      '..\\x.png',
      'abc.png',
      '',
      '00000000-0000-4000-8000-000000000000.exe',
      '00000000-0000-4000-8000-000000000000.png/../..',
      undefined,
      5,
    ])('rejeita nome malformado (%s)', async (nome) => {
      expect(await service.caminho(USUARIO_A, nome)).toBeUndefined();
    });
  });

  it.each([
    ['a.png', 'image/png'],
    ['a.webp', 'image/webp'],
    ['a.jpg', 'image/jpeg'],
  ])('tipoMime de %s é %s', (nome, tipo) => {
    expect(tipoMime(nome)).toBe(tipo);
  });
});
