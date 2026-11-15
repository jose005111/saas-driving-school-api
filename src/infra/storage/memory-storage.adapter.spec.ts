import { Readable } from 'node:stream';
import { NotFoundException } from '@nestjs/common';
import { MemoryStorageAdapter } from './memory-storage.adapter';

describe('MemoryStorageAdapter', () => {
  const adapter = new MemoryStorageAdapter();

  it('guarda e devolve o conteúdo em buffer e stream', async () => {
    const chave = 'escolas/e1/identidade/logo.png';
    await adapter.put(chave, Buffer.from('dados'), {
      contentType: 'image/png',
    });
    expect((await adapter.getBuffer(chave)).toString()).toBe('dados');
    const stream = await adapter.getStream(chave);
    const partes: Buffer[] = [];
    for await (const parte of stream) partes.push(parte as Buffer);
    expect(Buffer.concat(partes).toString()).toBe('dados');
  });

  it('aceita Readable como corpo', async () => {
    const chave = 'escolas/e1/identidade/a.webp';
    await adapter.put(chave, Readable.from(Buffer.from('webp')), {
      contentType: 'image/webp',
    });
    expect((await adapter.getBuffer(chave)).toString()).toBe('webp');
  });

  it('gera URL assinada determinística com expiração', async () => {
    const url = await adapter.getSignedUrl('escolas/e1/logo.png', 3600);
    expect(url).toContain('memory://escola-conducao/escolas/e1/logo.png');
    expect(url).toMatch(/\?expires=\d+$/);
  });

  it('remove chaves e lança 404 em chaves inexistentes', async () => {
    const chave = 'escolas/e1/identidade/x.png';
    await adapter.put(chave, Buffer.from('x'), { contentType: 'image/png' });
    await adapter.delete(chave);
    await expect(adapter.getBuffer(chave)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
