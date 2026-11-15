import { Injectable, NotFoundException } from '@nestjs/common';
import { Readable } from 'node:stream';
import {
  StoragePort,
  StoragePutOptions,
  streamParaBuffer,
} from './storage.port';

@Injectable()
export class MemoryStorageAdapter implements StoragePort {
  private readonly itens = new Map<
    string,
    { corpo: Buffer; contentType: string }
  >();

  async put(
    key: string,
    body: Buffer | Readable,
    opts: StoragePutOptions,
  ): Promise<void> {
    const corpo = Buffer.isBuffer(body) ? body : await streamParaBuffer(body);
    this.itens.set(key, { corpo, contentType: opts.contentType });
  }

  async getStream(key: string): Promise<Readable> {
    return Readable.from(await this.getBuffer(key));
  }

  getBuffer(key: string): Promise<Buffer> {
    const item = this.itens.get(key);
    if (!item)
      return Promise.reject(new NotFoundException('Ficheiro não encontrado'));
    return Promise.resolve(item.corpo);
  }

  getSignedUrl(key: string, ttlSegundos: number): Promise<string> {
    const expira = Math.floor(Date.now() / 1000) + ttlSegundos;
    return Promise.resolve(`memory://escola-conducao/${key}?expires=${expira}`);
  }

  delete(key: string): Promise<void> {
    this.itens.delete(key);
    return Promise.resolve();
  }
}
