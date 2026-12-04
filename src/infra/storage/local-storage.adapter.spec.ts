import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalStorageAdapter } from './local-storage.adapter';

describe('LocalStorageAdapter', () => {
  let pasta: string;

  beforeEach(async () => {
    pasta = await mkdtemp(join(tmpdir(), 'escola-storage-'));
  });

  afterEach(async () => {
    await rm(pasta, { recursive: true, force: true });
  });

  it('mantém a imagem disponível após criar outra instância', async () => {
    const chave = 'escolas/e1/identidade/logo.png';
    const original = new LocalStorageAdapter(pasta);
    await original.put(chave, Buffer.from('imagem'), {
      contentType: 'image/png',
    });
    const reiniciado = new LocalStorageAdapter(pasta);
    expect((await reiniciado.getBuffer(chave)).toString()).toBe('imagem');
    const stream = await reiniciado.getStream(chave);
    const partes: Buffer[] = [];
    for await (const parte of stream) partes.push(parte as Buffer);
    expect(Buffer.concat(partes).toString()).toBe('imagem');
  });

  it('recusa caminhos fora da pasta de armazenamento', async () => {
    const armazenamento = new LocalStorageAdapter(pasta);
    await expect(armazenamento.getBuffer('../segredo')).rejects.toThrow();
  });
});
