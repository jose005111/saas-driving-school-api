import { EstudantesService } from './estudantes.service';
import { MatriculasService } from '../matriculas/matriculas.service';

const actor = {
  id: 'user-id',
  escolaId: 'school-id',
  tipo: 'ESCOLA' as const,
  permVersion: 1,
};
const fonte = () => ({
  query: jest
    .fn()
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([{ total: '0' }]),
});

describe('Filtros booleanos', () => {
  it('emAtraso=false inclui só estudantes sem atraso na listagem e contagem', async () => {
    const db = fonte();
    await new EstudantesService(db as any, {} as any, {} as any).listar(
      { page: 1, limit: 20, emAtraso: 'false' } as any,
      actor,
    );
    expect(db.query.mock.calls[0][0]).toContain(
      'COALESCE(v.valor_em_atraso,0) <= 0',
    );
    expect(db.query.mock.calls[1][0]).toContain(
      'COALESCE(v.valor_em_atraso,0) <= 0',
    );
  });
  it('semTurma=false inclui só matrículas com turma atual', async () => {
    const db = fonte();
    await new MatriculasService(db as any).listar(
      { page: 1, limit: 20, semTurma: 'false' } as any,
      actor,
    );
    expect(db.query.mock.calls[0][0]).toContain('mt.id IS NOT NULL');
    expect(db.query.mock.calls[1][0]).toContain('mt.id IS NOT NULL');
  });
});
