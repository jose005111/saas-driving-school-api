import {
  ConflictException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { TurmasService } from './turmas.service';
import type { DataSource } from 'typeorm';

const actor = {
  id: 'user-id',
  escolaId: 'school-id',
  tipo: 'ESCOLA' as const,
  permVersion: 1,
};

describe('TurmasService', () => {
  it('filtra a listagem pelo ano e pelo escopo de filial', async () => {
    const query = jest
      .fn<Promise<unknown[]>, [sql: string, params?: unknown[]]>()
      .mockResolvedValueOnce([{ total: '1' }])
      .mockResolvedValueOnce([{ id: 'turma-id' }]);
    const service = new TurmasService({ query } as unknown as DataSource);
    const result = await service.listar(
      { ano: 2026, page: 1, limit: 20, ordem: 'asc' },
      actor,
      { codigo: 'turma:ver', escopo: 'FILIAL', filiais: ['filial-id'] },
    );
    expect(result.meta.total).toBe(1);
    expect(query.mock.calls[0][0]).toContain('t.ano=$3');
    expect(query.mock.calls[0][0]).toContain('t.filial_id = ANY($2)');
    expect(query.mock.calls[0][1]).toEqual(['school-id', ['filial-id'], 2026]);
  });

  it('combina datas, dia da semana, vagas livres e instrutor na mesma consulta', async () => {
    const query = jest
      .fn<Promise<unknown[]>, [sql: string, params?: unknown[]]>()
      .mockResolvedValueOnce([{ total: '2' }])
      .mockResolvedValueOnce([]);
    const service = new TurmasService({ query } as unknown as DataSource);
    await service.listar(
      {
        page: 1,
        limit: 20,
        ordem: 'asc',
        dataInicioDe: '2026-01-01',
        dataInicioAte: '2026-06-30',
        minVagasLivres: 3,
        diaSemana: 1,
        semInstrutor: 'false',
      },
      actor,
    );
    const [sql, params] = query.mock.calls[0];
    expect(sql).toContain('t.data_inicio>=$2');
    expect(sql).toContain('t.data_inicio<=$3');
    expect(sql).toContain('r.vagas_livres>=$4');
    expect(sql).toContain('$5=ANY(t.dias_semana)');
    expect(sql).toContain('t.instrutor_responsavel_id IS NOT NULL');
    expect(params).toEqual(['school-id', '2026-01-01', '2026-06-30', 3, 1]);
    expect(query.mock.calls[1][0]).toContain('t.data_inicio>=$2');
  });

  it('recusa intervalo de datas invertido antes de consultar a base de dados', async () => {
    const query = jest.fn<
      Promise<unknown[]>,
      [sql: string, params?: unknown[]]
    >();
    const service = new TurmasService({ query } as unknown as DataSource);
    await expect(
      service.listar(
        {
          page: 1,
          limit: 20,
          ordem: 'asc',
          dataInicioDe: '2026-12-01',
          dataInicioAte: '2026-01-01',
        },
        actor,
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(query).not.toHaveBeenCalled();
  });

  it('recusa uma transição de estado inválida sem atualizar a turma', async () => {
    const query = jest
      .fn<Promise<unknown[]>, [sql: string, params?: unknown[]]>()
      .mockResolvedValue([
        { id: 'turma-id', estado: 'PLANEADA', filialId: 'filial-id' },
      ]);
    const db = {
      transaction: (fn: (m: unknown) => Promise<unknown>) => fn({ query }),
    };
    const service = new TurmasService(db as unknown as DataSource);
    await expect(
      service.estado('turma-id', 'CONCLUIDA', undefined, actor),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(query).toHaveBeenCalledTimes(1);
  });
});
