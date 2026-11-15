import { Readable } from 'node:stream';

export const STORAGE_PORT = Symbol('STORAGE_PORT');

export interface StoragePutOptions {
  contentType: string;
}

export interface StoragePort {
  put(
    key: string,
    body: Buffer | Readable,
    opts: StoragePutOptions,
  ): Promise<void>;
  getStream(key: string): Promise<Readable>;
  getBuffer(key: string): Promise<Buffer>;
  getSignedUrl(key: string, ttlSegundos: number): Promise<string>;
  delete(key: string): Promise<void>;
}

export async function streamParaBuffer(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream)
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string));
  return Buffer.concat(chunks);
}
