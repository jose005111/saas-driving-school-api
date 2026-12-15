import { createReadStream } from 'node:fs';
import {
  mkdir,
  readFile,
  rename,
  stat,
  unlink,
  writeFile,
} from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { Injectable, NotFoundException } from '@nestjs/common';
import {
  StoragePort,
  StoragePutOptions,
  streamParaBuffer,
} from './storage.port';

@Injectable()
export class LocalStorageAdapter implements StoragePort {
  private readonly raiz: string;

  constructor(diretorio: string) {
    this.raiz = resolve(diretorio);
  }

  private caminho(chave: string): string {
    const destino = resolve(this.raiz, chave);
    if (!destino.startsWith(`${this.raiz}${sep}`))
      throw new NotFoundException('Ficheiro não encontrado');
    return destino;
  }

  async put(
    key: string,
    body: Buffer | Readable,
    opts: StoragePutOptions,
  ): Promise<void> {
    void opts;
    const destino = this.caminho(key);
    await mkdir(dirname(destino), { recursive: true });
    const temporario = `${destino}.${randomUUID()}.tmp`;
    const conteudo = Buffer.isBuffer(body)
      ? body
      : await streamParaBuffer(body);
    try {
      await writeFile(temporario, conteudo);
      await rename(temporario, destino);
    } catch (erro) {
      await unlink(temporario).catch(() => undefined);
      throw erro;
    }
  }

  async getStream(key: string): Promise<Readable> {
    const destino = this.caminho(key);
    try {
      await stat(destino);
      return createReadStream(destino);
    } catch {
      throw new NotFoundException('Ficheiro não encontrado');
    }
  }

  async getBuffer(key: string): Promise<Buffer> {
    try {
      return await readFile(this.caminho(key));
    } catch {
      throw new NotFoundException('Ficheiro não encontrado');
    }
  }

  getSignedUrl(key: string, ttlSegundos: number): Promise<string> {
    void ttlSegundos;
    return Promise.resolve(`local://${key}`);
  }

  async delete(key: string): Promise<void> {
    try {
      await unlink(this.caminho(key));
    } catch (erro) {
      if ((erro as NodeJS.ErrnoException).code !== 'ENOENT') throw erro;
    }
  }
}
