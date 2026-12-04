import {
  ConflictException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { UtilizadorAutenticado } from '../../common/guards/jwt-auth.guard';
import { Concessao } from '../acesso/resolver-permissoes';
import { AulasTeoricasService } from './aulas-teoricas.service';
import { AulasPraticasService } from './aulas-praticas.service';
import { AvaliacoesService } from './avaliacoes.service';

const actor: UtilizadorAutenticado = {
  id: 'utilizador',
  escolaId: 'escola',
  tipo: 'ESCOLA',
  permVersion: 1,
};
const concessao: Concessao = {
  codigo: 'aula_teorica:ver',
  escopo: 'FILIAL',
  filiais: ['filial'],
};

describe('Aulas', () => {
  it('isola a listagem teórica por escola e filial', async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce([{ total: '0' }])
      .mockResolvedValueOnce([]);
    const service = new AulasTeoricasService({
      query,
    } as unknown as DataSource);
    await service.listar(
      { page: 1, limit: 20, ordem: 'asc', estado: 'AGENDADA' },
      actor,
      concessao,
    );
    const [sql, params] = query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain('a.escola_id=$1');
    expect(sql).toContain('t.filial_id = ANY($2)');
    expect(params).toEqual(['escola', ['filial'], 'AGENDADA']);
  });

  it('recusa a conclusão de uma aula teórica já finalizada', async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce([{ id: 'aula', estado: 'REALIZADA' }]);
    const db = {
      transaction: (fn: (manager: EntityManager) => Promise<unknown>) =>
        fn({ query } as unknown as EntityManager),
    } as unknown as DataSource;
    const service = new AulasTeoricasService(db);
    await expect(
      service.transicao('aula', 'CANCELADA', actor),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('recusa presenças duplicadas antes de escrever', async () => {
    const transaction = jest.fn();
    const db = { transaction } as unknown as DataSource;
    const service = new AulasTeoricasService(db);
    await expect(
      service.registarPresencas(
        'aula',
        [
          { matriculaId: 'mat', estado: 'PRESENTE' },
          { matriculaId: 'mat', estado: 'FALTA' },
        ],
        actor,
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('verifica conflitos de instrutor, veículo e matrícula na agenda', async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce([{ total: '0' }])
      .mockResolvedValueOnce([]);
    const service = new AulasPraticasService({
      query,
    } as unknown as DataSource);
    await service.listar(
      {
        page: 1,
        limit: 20,
        ordem: 'asc',
        instrutorId: 'instrutor',
        estado: 'AGENDADA',
      },
      actor,
    );
    const [sql, params] = query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain('a.instrutor_id=$2');
    expect(sql).toContain('a.estado=$3');
    expect(params).toEqual(['escola', 'instrutor', 'AGENDADA']);
  });

  it('limita avaliações ao estudante e à escola', async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce([{ total: '0' }])
      .mockResolvedValueOnce([]);
    const service = new AvaliacoesService({ query } as unknown as DataSource);
    await service.listar(
      { page: 1, limit: 20, ordem: 'asc', estudanteId: 'estudante' },
      actor,
    );
    const [sql, params] = query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain('a.escola_id=$1');
    expect(sql).toContain('m.estudante_id=$2');
    expect(params).toEqual(['escola', 'estudante']);
  });

  it.each([
    [8.99, 'NAO_APTO'],
    [9, 'APTO'],
  ])(
    'usa a nota máxima e mínima configuradas para a avaliação com nota %s',
    async (nota, resultado) => {
      const query = jest.fn((sql: string) => {
        if (sql.includes('FROM matricula WHERE id='))
          return Promise.resolve([
            { id: 'mat', filialId: 'filial', curriculoId: 'curriculo' },
          ]);
        if (sql.includes('FROM escola_configuracao'))
          return Promise.resolve([
            { notaMaxima: '15.00', notaMinimaAprovacao: '9.00' },
          ]);
        if (sql.includes('INSERT INTO avaliacao'))
          return Promise.resolve([{ id: 'avaliacao' }]);
        return Promise.resolve([]);
      });
      const manager = { query } as unknown as EntityManager;
      const db = {
        transaction: (fn: (m: EntityManager) => Promise<unknown>) =>
          fn(manager),
      } as unknown as DataSource;
      const service = new AvaliacoesService(db);
      await expect(
        service.criar(
          {
            matriculaId: 'mat',
            tipo: 'PROVA_INTERNA',
            dataAvaliacao: '2026-11-15',
            nota,
          },
          actor,
        ),
      ).resolves.toEqual({ id: 'avaliacao' });
      expect(query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO avaliacao'),
        [
          'escola',
          'mat',
          null,
          null,
          null,
          'PROVA_INTERNA',
          '2026-11-15',
          nota,
          15,
          resultado,
          null,
          'utilizador',
        ],
      );
    },
  );

  it('retira o resultado quando a nota é apagada na edição', async () => {
    const query = jest.fn((sql: string) => {
      if (sql.includes('FROM avaliacao a JOIN matricula'))
        return Promise.resolve([
          {
            id: 'avaliacao',
            matriculaId: 'mat',
            filialId: 'filial',
            aulaPraticaId: null,
            moduloId: null,
            avaliadorId: null,
            tipo: 'PROVA_INTERNA',
            dataAvaliacao: '2026-11-15',
            nota: '8.00',
            notaMaxima: '10.00',
            resultado: 'APTO',
            observacoes: null,
          },
        ]);
      if (sql.includes('FROM matricula WHERE id='))
        return Promise.resolve([
          { id: 'mat', filialId: 'filial', curriculoId: 'curriculo' },
        ]);
      if (sql.includes('FROM escola_configuracao'))
        return Promise.resolve([
          { notaMaxima: '20.00', notaMinimaAprovacao: '12.00' },
        ]);
      return Promise.resolve([]);
    });
    const manager = { query } as unknown as EntityManager;
    const db = {
      transaction: (fn: (m: EntityManager) => Promise<unknown>) => fn(manager),
    } as unknown as DataSource;
    const service = new AvaliacoesService(db);
    await service.editar('avaliacao', { nota: null }, actor);
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE avaliacao SET'),
      [
        null,
        null,
        null,
        'PROVA_INTERNA',
        '2026-11-15',
        null,
        20,
        null,
        null,
        'avaliacao',
        'escola',
      ],
    );
  });
});
