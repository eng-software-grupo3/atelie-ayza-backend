import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const MAX_FOTO_BYTES = 5 * 1024 * 1024;
export type FotoUpload = { buffer: Buffer; size: number };

// Nome gerado pelo servidor: <uuid>.<jpg|png|webp>. Qualquer outro formato é rejeitado,
// o que também impede path traversal (../ não casa com esta expressão).
export const NOME_FOTO =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;
const ID_USUARIO =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function tipoDetectado(buffer: Buffer): 'jpg' | 'png' | 'webp' | undefined {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  )
    return 'jpg';
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    return 'png';
  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  )
    return 'webp';
  return undefined;
}

export function tipoMime(nome: string): string {
  if (nome.endsWith('.png')) return 'image/png';
  if (nome.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

// Fotos do corpo da cliente (RNF/LEG-05): ficam fora da pasta uploads/, que o Nest serve como
// arquivos estáticos, e cada usuário tem a sua subpasta. Quem entrega a foto é uma rota autenticada.
@Injectable()
export class FotosClienteService {
  private readonly logger = new Logger(FotosClienteService.name);

  private raiz(): string {
    return (
      process.env.FOTOS_CLIENTE_DIR ||
      join(process.cwd(), 'storage/fotos-clientes')
    );
  }

  private pasta(idUsuario: string): string {
    if (!ID_USUARIO.test(idUsuario)) throw new Error('id de usuário inválido');
    return join(this.raiz(), idUsuario.toLowerCase());
  }

  async salvar(idUsuario: string, arquivo?: FotoUpload): Promise<string> {
    if (!arquivo) throw new BadRequestException('foto obrigatória');
    if (
      arquivo.size > MAX_FOTO_BYTES ||
      arquivo.buffer.length > MAX_FOTO_BYTES
    ) {
      throw new PayloadTooLargeException();
    }
    const extensao = tipoDetectado(arquivo.buffer);
    if (!extensao)
      throw new UnsupportedMediaTypeException('Foto deve ser JPG, PNG ou WebP');

    const nome = `${randomUUID()}.${extensao}`;
    const pasta = this.pasta(idUsuario);
    try {
      await mkdir(pasta, { recursive: true });
      await writeFile(join(pasta, nome), arquivo.buffer, { flag: 'wx' });
    } catch (erro) {
      this.logger.error(
        `Falha ao salvar a foto do cliente: ${(erro as Error).message}`,
      );
      throw new InternalServerErrorException('Falha ao salvar foto');
    }
    return nome;
  }

  /** Caminho do arquivo, se o nome for válido e o arquivo existir na pasta deste usuário. */
  async caminho(idUsuario: string, nome: unknown): Promise<string | undefined> {
    if (typeof nome !== 'string' || !NOME_FOTO.test(nome)) return undefined;
    const caminho = join(this.pasta(idUsuario), nome);
    try {
      return (await stat(caminho)).isFile() ? caminho : undefined;
    } catch {
      return undefined;
    }
  }
}
