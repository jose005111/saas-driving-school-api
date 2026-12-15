import { PlataformaService } from './plataforma.service';
import { AcessoService } from '../acesso/acesso.service';
import { FiliaisService } from '../escolas/filiais.service';
import type { DataSource } from 'typeorm';
import type { PermissoesService } from '../acesso/permissoes.service';
import type { StoragePort } from '../../infra/storage/storage.port';

const actor = {
  id: 'user-id',
  escolaId: 'school-id',
  tipo: 'ESCOLA' as const,
  permVersion: 1,
};
const db = () => ({
  query: jest
    .fn<Promise<unknown[]>, [sql: string, params?: unknown[]]>()
    .mockResolvedValueOnce([{ id: 'one' }])
    .mockResolvedValueOnce([{ total: '1' }]),
});

describe('Filtros paginados', () => {
  it('filtra escolas por nome e estado na listagem e na contagem', async () => {
    const fonte = db();
    await new PlataformaService(fonte as unknown as DataSource).escolas({
      page: 1,
      limit: 20,
      ordem: 'asc',
      search: 'nova',
      estado: 'ATIVA',
    });
    expect(fonte.query.mock.calls[0][0]).toContain('nome ILIKE $1');
    expect(fonte.query.mock.calls[0][0]).toContain('estado=$2');
    expect(fonte.query.mock.calls[1][0]).toContain('estado=$2');
    expect(fonte.query.mock.calls[1][1]).toEqual(['%nova%', 'ATIVA']);
  });
  it('filtra planos por nome ou código e estado ativo', async () => {
    const fonte = db();
    await new PlataformaService(fonte as unknown as DataSource).planos({
      page: 1,
      limit: 20,
      ordem: 'asc',
      search: 'basico',
      ativo: 'false',
    });
    expect(fonte.query.mock.calls[0][0]).toContain('ativo=$2');
    expect(fonte.query.mock.calls[1][1]).toEqual(['%basico%', false]);
  });
  it('filtra perfis por texto, origem e estado', async () => {
    const fonte = db();
    await new AcessoService(
      fonte as unknown as DataSource,
      {} as PermissoesService,
      {} as StoragePort,
    ).perfis(
      {
        page: 1,
        limit: 20,
        ordem: 'asc',
        search: 'prof',
        ativo: 'true',
        eSistema: 'false',
      },
      actor,
    );
    expect(fonte.query.mock.calls[0][0]).toContain('e_sistema=$4');
    expect(fonte.query.mock.calls[1][1]).toEqual([
      'school-id',
      '%prof%',
      true,
      false,
    ]);
  });
  it('filtra filiais por tipo, província e município dentro da escola', async () => {
    const fonte = db();
    await new FiliaisService(fonte as unknown as DataSource).listar(
      { page: 1, limit: 20, search: '', ordem: 'asc' },
      actor,
      undefined,
      true,
      false,
      'Luanda',
      'Belas',
    );
    expect(fonte.query.mock.calls[0][0]).toContain('f.principal=$3');
    expect(fonte.query.mock.calls[0][0]).toContain('f.provincia ILIKE $4');
    expect(fonte.query.mock.calls[1][1]).toEqual([
      'school-id',
      true,
      false,
      '%Luanda%',
      '%Belas%',
    ]);
  });
  it('inclui o dia inteiro no limite final da auditoria', async () => {
    const fonte = db();
    await new AcessoService(
      fonte as unknown as DataSource,
      {} as PermissoesService,
      {} as StoragePort,
    ).auditoria(
      { page: 1, limit: 20, ordem: 'asc' },
      actor,
      undefined,
      undefined,
      undefined,
      '2026-11-01',
      '2026-11-14',
    );
    expect(fonte.query.mock.calls[0][0]).toContain(
      "criado_em < ($3::date + interval '1 day')",
    );
    expect(fonte.query.mock.calls[1][1]).toEqual([
      'school-id',
      '2026-11-01',
      '2026-11-14',
    ]);
  });
});
