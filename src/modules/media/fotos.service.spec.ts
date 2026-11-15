import {
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { StoragePort } from '../../infra/storage/storage.port';
import { FotosService } from './fotos.service';

const actor = {
  id: 'user',
  escolaId: 'school',
  tipo: 'ESCOLA',
  permVersion: 1,
} as const;
const ficheiro = {
  size: 8,
  buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]),
} as Express.Multer.File;

describe('FotosService', () => {
  it('lê a imagem guardada de um estudante da mesma escola', async () => {
    const query = jest.fn().mockResolvedValue([
      {
        id: 'registo',
        filialId: 'filial',
        utilizadorId: null,
        fotoKey: 'guardada',
      },
    ]);
    const getBuffer = jest.fn().mockResolvedValue(ficheiro.buffer);
    const service = new FotosService(
      { query } as unknown as DataSource,
      { getBuffer } as unknown as StoragePort,
    );
    await expect(service.ler('estudantes', 'registo', actor)).resolves.toEqual({
      buffer: ficheiro.buffer,
      contentType: 'image/png',
    });
    expect(getBuffer).toHaveBeenCalledWith('guardada');
  });
  it('recusa ficheiro que não é imagem antes de guardar', async () => {
    const query = jest.fn().mockResolvedValue([
      {
        id: 'registo',
        filialId: 'filial',
        utilizadorId: null,
        fotoKey: null,
      },
    ]);
    const put = jest.fn();
    const service = new FotosService(
      { query } as unknown as DataSource,
      { put } as unknown as StoragePort,
    );
    await expect(
      service.enviar(
        'instrutores',
        'registo',
        { ...ficheiro, buffer: Buffer.from('texto') },
        actor,
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(put).not.toHaveBeenCalled();
  });

  it('recusa registo de outra escola', async () => {
    const query = jest.fn().mockResolvedValue([]);
    const service = new FotosService(
      { query } as unknown as DataSource,
      {} as StoragePort,
    );
    await expect(
      service.enviar('veiculos', 'registo', ficheiro, actor),
    ).rejects.toBeInstanceOf(NotFoundException);
    const [sql, params] = query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain('r.escola_id=$2');
    expect(params).toEqual(['registo', 'school']);
  });

  it('substitui a foto e remove o ficheiro anterior após atualizar a base', async () => {
    const operacoes: string[] = [];
    const query = jest.fn().mockResolvedValue([
      {
        id: 'registo',
        filialId: 'filial',
        utilizadorId: null,
        fotoKey: 'antiga',
      },
    ]);
    const manager = {
      query: jest.fn().mockImplementation(() => {
        operacoes.push('base');
        return Promise.resolve([]);
      }),
    } as unknown as EntityManager;
    const db = {
      query,
      transaction: (fn: (m: EntityManager) => Promise<unknown>) => fn(manager),
    } as unknown as DataSource;
    const apagar = jest.fn().mockImplementation(() => {
      operacoes.push('apagar');
      return Promise.resolve();
    });
    const storage = {
      put: jest.fn().mockImplementation(() => {
        operacoes.push('guardar');
        return Promise.resolve();
      }),
      delete: apagar,
      getSignedUrl: jest.fn().mockResolvedValue('/imagem'),
    } as unknown as StoragePort;
    const service = new FotosService(db, storage);
    await expect(
      service.enviar('funcionarios', 'registo', ficheiro, actor),
    ).resolves.toEqual({ id: 'registo', fotoUrl: '/imagem' });
    expect(operacoes).toEqual(['guardar', 'base', 'base', 'apagar']);
    expect(apagar).toHaveBeenCalledWith('antiga');
  });
});
