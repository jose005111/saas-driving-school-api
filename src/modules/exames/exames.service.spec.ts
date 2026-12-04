import {
  ConflictException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { ElegibilidadeService } from './elegibilidade.service';
import { ExamesService } from './exames.service';

const actor = {
  id: 'utilizador-1',
  escolaId: 'escola-1',
  tipo: 'ESCOLA' as const,
  permVersion: 1,
};
const sessao = {
  id: 'sessao-1',
  filialId: 'filial-1',
  categoriaId: 'categoria-1',
  tipo: 'TEORICO' as const,
  dataExame: '2026-12-10',
  estado: 'AGENDADA',
  vagas: 1,
};
const matricula = {
  id: 'matricula-1',
  filialId: 'filial-1',
  categoriaId: 'categoria-1',
  estudanteId: 'estudante-1',
  incluiTaxas: false,
};

describe('ExamesService.inscrever', () => {
  function preparar(
    ocupadas: number,
    elegivel: boolean,
    taxaNaMatricula = false,
    tentativas = 1,
  ) {
    const query = jest.fn((sql: string) => {
      if (sql.includes('FROM sessao_exame s JOIN categoria_carta'))
        return Promise.resolve([sessao]);
      if (sql.includes('FROM matricula m LEFT JOIN pacote'))
        return Promise.resolve([matricula]);
      if (
        sql.includes(
          'COUNT(*) AS total FROM inscricao_exame WHERE sessao_exame_id',
        )
      )
        return Promise.resolve([{ total: String(ocupadas) }]);
      if (sql.includes('SELECT id FROM inscricao_exame WHERE sessao_exame_id'))
        return Promise.resolve([]);
      if (sql.includes('COUNT(*) AS total FROM inscricao_exame i JOIN'))
        return Promise.resolve([{ total: String(tentativas) }]);
      if (sql.includes('FROM cobranca c JOIN servico_cobravel'))
        return Promise.resolve(
          taxaNaMatricula ? [{ id: 'cobranca-matricula' }] : [],
        );
      if (sql.includes('FROM servico_cobravel'))
        return Promise.resolve([
          { id: 'servico-1', nome: 'Exame teórico', valor: '1500.00' },
        ]);
      if (sql.includes('INSERT INTO cobranca'))
        return Promise.resolve([{ id: 'cobranca-1' }]);
      if (sql.includes('INSERT INTO inscricao_exame'))
        return Promise.resolve([{ id: 'inscricao-1' }]);
      return Promise.resolve([]);
    });
    const manager = { query } as unknown as EntityManager;
    const db = {
      transaction: (fn: (m: EntityManager) => Promise<unknown>) => fn(manager),
    } as unknown as DataSource;
    const verificar = jest.fn().mockResolvedValue({
      elegivel,
      bloqueios: elegivel
        ? []
        : [{ codigo: 'DOCUMENTOS_EM_FALTA', mensagem: 'Faltam documentos.' }],
    });
    const elegibilidade = { verificar } as unknown as ElegibilidadeService;
    return {
      service: new ExamesService(db, elegibilidade),
      query,
      verificar,
    };
  }

  it('regista tentativa e cobrança na mesma transação', async () => {
    const { service, query, verificar } = preparar(0, true);
    await expect(
      service.inscrever(
        'sessao-1',
        { matriculaId: 'matricula-1' },
        actor,
        undefined,
        {
          codigo: 'exame:gerir',
          escopo: 'ESCOLA',
          filiais: null,
        },
      ),
    ).resolves.toEqual({
      id: 'inscricao-1',
      tentativa: 2,
      cobrancaId: 'cobranca-1',
    });
    expect(verificar).toHaveBeenCalledWith(
      'matricula-1',
      'TEORICO',
      actor,
      undefined,
      expect.anything(),
    );
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO cobranca'),
      [
        'escola-1',
        'filial-1',
        'estudante-1',
        'matricula-1',
        'servico-1',
        'Exame teórico',
        '1500.00',
        '2026-12-10',
        'utilizador-1',
      ],
    );
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO inscricao_exame'),
      [
        'escola-1',
        'sessao-1',
        'matricula-1',
        'cobranca-1',
        2,
        '1500.00',
        'utilizador-1',
      ],
    );
  });

  it('rejeita a última vaga ocupada antes de criar cobrança', async () => {
    const { service, query } = preparar(1, true);
    await expect(
      service.inscrever('sessao-1', { matriculaId: 'matricula-1' }, actor),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(query).not.toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO cobranca'),
      expect.anything(),
    );
  });
  it('não cobra novamente a primeira taxa já lançada na matrícula', async () => {
    const { service, query } = preparar(0, true, true, 0);
    await expect(
      service.inscrever('sessao-1', { matriculaId: 'matricula-1' }, actor),
    ).resolves.toEqual({ id: 'inscricao-1', tentativa: 1, cobrancaId: null });
    expect(
      query.mock.calls.some(([sql]: [string]) =>
        sql.includes('INSERT INTO cobranca'),
      ),
    ).toBe(false);
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO inscricao_exame'),
      ['escola-1', 'sessao-1', 'matricula-1', null, 1, '0.00', 'utilizador-1'],
    );
  });

  it('devolve bloqueios de elegibilidade sem criar inscrição', async () => {
    const { service, query } = preparar(0, false);
    await expect(
      service.inscrever('sessao-1', { matriculaId: 'matricula-1' }, actor),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(query).not.toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO inscricao_exame'),
      expect.anything(),
    );
  });
});

describe('ExamesService.resultado', () => {
  it('cria processo da carta após aprovação no exame prático', async () => {
    const query = jest.fn((sql: string) => {
      if (sql.includes('FROM escola_configuracao'))
        return Promise.resolve([{ minima: '10.00', maxima: '20.00' }]);
      if (sql.includes('FROM inscricao_exame i JOIN sessao_exame s'))
        return Promise.resolve([
          {
            id: 'inscricao-1',
            sessaoExameId: 'sessao-1',
            matriculaId: 'matricula-1',
            cobrancaId: null,
            estado: 'INSCRITO',
            resultado: 'PENDENTE',
            nota: null,
            sessaoEstado: 'AGENDADA',
            tipo: 'PRATICO',
            dataExame: '2026-11-01',
            filialId: 'filial-1',
            estudanteId: 'estudante-1',
          },
        ]);
      return Promise.resolve([]);
    });
    const manager = { query } as unknown as EntityManager;
    const db = {
      transaction: (fn: (m: EntityManager) => Promise<unknown>) => fn(manager),
    } as unknown as DataSource;
    const service = new ExamesService(db, {} as ElegibilidadeService);
    await expect(
      service.resultado(
        'inscricao-1',
        {
          estado: 'PRESENTE',
          resultado: 'APROVADO',
          nota: '18.00',
        },
        actor,
      ),
    ).resolves.toEqual({
      id: 'inscricao-1',
      estado: 'PRESENTE',
      resultado: 'APROVADO',
      nota: '18.00',
    });
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO processo_carta'),
      ['escola-1', 'matricula-1', 'utilizador-1'],
    );
  });
});

describe('Resultado calculado pela nota', () => {
  function preparar(
    notaAnterior: string | null = null,
    resultadoAnterior = 'PENDENTE',
    minima = '10.00',
  ) {
    const query = jest.fn((sql: string) => {
      if (sql.includes('FROM escola_configuracao'))
        return Promise.resolve([{ minima, maxima: '20.00' }]);
      if (
        sql.includes('FROM inscricao_exame i JOIN sessao_exame s') &&
        sql.includes('WHERE i.id=$1')
      )
        return Promise.resolve([
          {
            id: 'inscricao-1',
            sessaoExameId: 'sessao-1',
            matriculaId: 'matricula-1',
            cobrancaId: null,
            estado: 'PRESENTE',
            resultado: resultadoAnterior,
            nota: notaAnterior,
            sessaoEstado: 'AGENDADA',
            tipo: 'TEORICO',
            dataExame: '2026-11-01',
            filialId: 'filial-1',
            estudanteId: 'estudante-1',
          },
        ]);
      return Promise.resolve([]);
    });
    const manager = { query } as unknown as EntityManager;
    const db = {
      transaction: (fn: (m: EntityManager) => Promise<unknown>) => fn(manager),
    } as unknown as DataSource;
    return {
      service: new ExamesService(db, {} as ElegibilidadeService),
      query,
    };
  }

  it.each([
    ['9.99', 'REPROVADO'],
    ['10.00', 'APROVADO'],
    ['20.00', 'APROVADO'],
  ])('nota %s produz %s', async (nota, resultado) => {
    const { service, query } = preparar();
    await expect(
      service.resultado('inscricao-1', { estado: 'PRESENTE', nota }, actor),
    ).resolves.toMatchObject({ resultado, nota });
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE inscricao_exame'),
      [
        'inscricao-1',
        'escola-1',
        'PRESENTE',
        resultado,
        nota,
        null,
        'utilizador-1',
      ],
    );
  });

  it('rejeita resultado manual incoerente com a nota', async () => {
    const { service, query } = preparar();
    await expect(
      service.resultado(
        'inscricao-1',
        { estado: 'PRESENTE', nota: '8.00', resultado: 'APROVADO' },
        actor,
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(query).not.toHaveBeenCalledWith(
      expect.stringContaining('UPDATE inscricao_exame'),
      expect.anything(),
    );
  });

  it('rejeita nota acima de 20', async () => {
    const { service } = preparar();
    await expect(
      service.resultado(
        'inscricao-1',
        { estado: 'PRESENTE', nota: '20.01' },
        actor,
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('usa a nota mínima configurada pela escola', async () => {
    const { service } = preparar(null, 'PENDENTE', '12.00');
    await expect(
      service.resultado(
        'inscricao-1',
        { estado: 'PRESENTE', nota: '11.99' },
        actor,
      ),
    ).resolves.toMatchObject({ resultado: 'REPROVADO' });
    await expect(
      service.resultado(
        'inscricao-1',
        { estado: 'PRESENTE', nota: '12.00' },
        actor,
      ),
    ).resolves.toMatchObject({ resultado: 'APROVADO' });
  });
});

describe('ExamesService.criarSessao', () => {
  it('valida categoria e filial ativas da escola antes de gravar', async () => {
    const query = jest.fn((sql: string) => {
      if (sql.includes('FROM categoria_carta'))
        return Promise.resolve([{ id: 'categoria-1' }]);
      if (sql.includes('FROM filial'))
        return Promise.resolve([{ id: 'filial-1' }]);
      if (sql.includes('INSERT INTO sessao_exame'))
        return Promise.resolve([{ id: 'sessao-1' }]);
      return Promise.resolve([]);
    });
    const manager = { query } as unknown as EntityManager;
    const db = {
      transaction: (fn: (m: EntityManager) => Promise<unknown>) => fn(manager),
    } as unknown as DataSource;
    const service = new ExamesService(db, {} as ElegibilidadeService);
    await expect(
      service.criarSessao(
        {
          categoriaId: 'categoria-1',
          filialId: 'filial-1',
          tipo: 'TEORICO',
          dataExame: '2026-12-10',
        },
        actor,
      ),
    ).resolves.toEqual({ id: 'sessao-1' });
    expect(query).toHaveBeenCalledWith(expect.stringContaining('ativa=true'), [
      'categoria-1',
      'escola-1',
    ]);
  });
});
