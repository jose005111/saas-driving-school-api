import { EstudantesService } from './estudantes.service';
import { MatriculasService } from '../matriculas/matriculas.service';
import type { DataSource } from 'typeorm';
import type { StoragePort } from '../../infra/storage/storage.port';
import type { EstudantesQueryDto } from './dto/estudantes.dto';
import type { MatriculasQueryDto } from '../matriculas/dto/matriculas.dto';

const actor = {
  id: 'user-id',
  escolaId: 'school-id',
  tipo: 'ESCOLA' as const,
  permVersion: 1,
};
const fonte = () => ({
  query: jest
    .fn<Promise<unknown[]>, [sql: string, params?: unknown[]]>()
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([{ total: '0' }]),
});
const chamada = (db: ReturnType<typeof fonte>, indice: number) =>
  db.query.mock.calls[indice];

describe('Filtros booleanos', () => {
  it('emAtraso=false inclui só estudantes sem atraso na listagem e contagem', async () => {
    const db = fonte();
    await new EstudantesService(
      db as unknown as DataSource,
      {} as StoragePort,
      {} as MatriculasService,
    ).listar(
      { page: 1, limit: 20, emAtraso: 'false' } as EstudantesQueryDto,
      actor,
    );
    expect(chamada(db, 0)[0]).toContain('COALESCE(v.valor_em_atraso,0) <= 0');
    expect(chamada(db, 1)[0]).toContain('COALESCE(v.valor_em_atraso,0) <= 0');
  });
  it('semTurma=false inclui só matrículas com turma atual', async () => {
    const db = fonte();
    await new MatriculasService(db as unknown as DataSource).listar(
      { page: 1, limit: 20, semTurma: 'false' } as MatriculasQueryDto,
      actor,
    );
    expect(chamada(db, 0)[0]).toContain('mt.id IS NOT NULL');
    expect(chamada(db, 1)[0]).toContain('mt.id IS NOT NULL');
  });
});
