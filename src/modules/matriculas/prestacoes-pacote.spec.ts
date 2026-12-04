import { EntityManager, DataSource } from 'typeorm';
import { MatriculasService } from './matriculas.service';

const actor = {
  id: 'user-1',
  escolaId: 'school-1',
  tipo: 'ESCOLA' as const,
  permVersion: 1,
};
describe('Prestações do pacote', () => {
  function setup(incluiTaxasExame = false) {
    const query = jest.fn((sql: string) => {
      if (sql.includes('FROM estudante WHERE'))
        return Promise.resolve([
          { id: 'student-1', filialId: 'branch-1', estado: 'ATIVO', idade: 20 },
        ]);
      if (sql.includes('FROM categoria_carta'))
        return Promise.resolve([
          { id: 'category-1', idadeMinima: 18, ativa: true },
        ]);
      if (sql.includes('FROM curriculo WHERE'))
        return Promise.resolve([{ id: 'curriculum-1' }]);
      if (sql.includes('FROM pacote WHERE'))
        return Promise.resolve([
          { preco: '100.00', prestacoesMax: 3, incluiTaxasExame },
        ]);
      if (sql.includes('FROM servico_cobravel'))
        return Promise.resolve([
          {
            id: 'service-material',
            nome: 'Material',
            tipo: 'MATERIAL',
            valor: '12.50',
          },
          {
            id: 'service-exame',
            nome: 'Exame teórico',
            tipo: 'TAXA_EXAME',
            valor: '15.00',
          },
        ]);
      if (sql.includes('FROM matricula WHERE estudante_id'))
        return Promise.resolve([]);
      if (sql.includes('SELECT to_char(COALESCE'))
        return Promise.resolve([{ data: '2026-01-15', ano: 2026 }]);
      if (sql.includes("fn_proximo_numero($1,'MATRICULA'"))
        return Promise.resolve([{ numero: 1 }]);
      if (sql.includes('INSERT INTO matricula ('))
        return Promise.resolve([{ id: 'enrolment-1' }]);
      return Promise.resolve([]);
    });
    return {
      service: new MatriculasService({} as DataSource),
      manager: { query } as unknown as EntityManager,
      query,
    };
  }
  it('gera automaticamente exatamente três prestações que somam o preço do pacote', async () => {
    const { service, manager, query } = setup();
    await service.criarComManager(
      manager,
      {
        estudanteId: 'student-1',
        categoriaId: 'category-1',
        pacoteId: 'package-1',
        dataMatricula: '2026-01-15',
      },
      actor,
    );
    const cobrancas = query.mock.calls.filter(([sql]: [string]) =>
      sql.includes("'PACOTE','PACOTE'"),
    );
    expect(cobrancas).toHaveLength(3);
    expect(
      cobrancas.map(([, params]: [string, unknown[]]) => params[7]),
    ).toEqual(['33.33', '33.33', '33.34']);
    expect(
      cobrancas.map(([, params]: [string, unknown[]]) => params[8]),
    ).toEqual(['2026-01-15', '2026-02-15', '2026-03-15']);
  });
  it('cobra serviços marcados na matrícula com o preço cadastrado', async () => {
    const { service, manager, query } = setup();
    await service.criarComManager(
      manager,
      {
        estudanteId: 'student-1',
        categoriaId: 'category-1',
        pacoteId: 'package-1',
        dataMatricula: '2026-01-15',
      },
      actor,
    );
    const cobrancas = query.mock.calls.filter(
      ([sql]: [string]) =>
        sql.includes('INSERT INTO cobranca') && sql.includes("'MATRICULA'"),
    );
    expect(cobrancas).toHaveLength(2);
    expect(
      cobrancas.map(([, params]: [string, unknown[]]) => [
        params[4],
        params[7],
        params[8],
      ]),
    ).toEqual([
      ['service-material', '12.50', '2026-01-15'],
      ['service-exame', '15.00', '2026-01-15'],
    ]);
  });
  it('não cobra antecipadamente taxas que o pacote já inclui', async () => {
    const { service, manager, query } = setup(true);
    await service.criarComManager(
      manager,
      {
        estudanteId: 'student-1',
        categoriaId: 'category-1',
        pacoteId: 'package-1',
        dataMatricula: '2026-01-15',
      },
      actor,
    );
    const cobrancas = query.mock.calls.filter(
      ([sql]: [string]) =>
        sql.includes('INSERT INTO cobranca') && sql.includes("'MATRICULA'"),
    );
    expect(cobrancas).toHaveLength(1);
    expect(cobrancas[0][1][4]).toBe('service-material');
  });
});
