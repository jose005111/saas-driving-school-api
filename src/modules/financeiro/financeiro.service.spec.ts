import {
  ConflictException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { FinanceiroService } from './financeiro.service';
import { MemoryStorageAdapter } from '../../infra/storage/memory-storage.adapter';
import { RegistarPagamentoDto } from './dto/financeiro.dto';

const actor = {
  id: 'user-1',
  escolaId: 'school-1',
  tipo: 'ESCOLA' as const,
  permVersion: 1,
};
const grant = {
  codigo: 'pagamento:registar',
  escopo: 'ESCOLA' as const,
  filiais: null,
};
const dto: RegistarPagamentoDto = {
  estudanteId: 'student-1',
  filialId: 'branch-1',
  valorTotal: '100.00',
  metodo: 'NUMERARIO',
  alocarAutomaticamente: true,
};
const storage = new MemoryStorageAdapter();

describe('FinanceiroService.registarPagamento', () => {
  function setup(
    balances: string[],
    old?: {
      valorTotal: string;
      estudanteId: string;
      filialId: string;
      id: string;
    },
  ) {
    const query = jest.fn((sql: string) => {
      if (
        sql.includes(
          'FROM pagamento p WHERE p.escola_id=$1 AND p.idempotency_key',
        )
      )
        return Promise.resolve(
          old
            ? [
                {
                  ...old,
                  estado: 'CONFIRMADO',
                  metodo: 'NUMERARIO',
                  referenciaExterna: null,
                },
              ]
            : [],
        );
      if (sql.includes('FROM estudante WHERE'))
        return Promise.resolve([{ id: 'student-1' }]);
      if (sql.includes('FROM filial WHERE'))
        return Promise.resolve([{ id: 'branch-1' }]);
      if (sql.includes('FROM cobranca WHERE escola_id=$1 AND estudante_id'))
        return Promise.resolve(
          balances.map((_, i) => ({ id: `charge-${i + 1}` })),
        );
      if (sql.includes('FOR UPDATE'))
        return Promise.resolve(
          balances.map((_, i) => ({
            id: `charge-${i + 1}`,
            estudanteId: 'student-1',
            estado: 'ABERTA',
            valor: '100.00',
          })),
        );
      if (sql.includes('FROM vw_cobranca WHERE'))
        return Promise.resolve(
          balances.map((saldo, i) => ({
            id: `charge-${i + 1}`,
            saldo,
            dataVencimento: `2026-12-0${i + 1}`,
          })),
        );
      if (sql.includes('fn_proximo_numero'))
        return Promise.resolve([{ numero: 7 }]);
      if (sql.includes('EXTRACT(YEAR FROM now()'))
        return Promise.resolve([{ ano: 2026 }]);
      if (sql.includes('INSERT INTO pagamento ('))
        return Promise.resolve([{ id: 'payment-1' }]);
      if (sql.includes('FROM pagamento p WHERE p.id='))
        return Promise.resolve([
          { id: 'payment-1', numero: 'REC-2026-000007', estado: 'CONFIRMADO' },
        ]);
      if (sql.includes('FROM pagamento_alocacao a JOIN cobranca'))
        return Promise.resolve([]);
      if (sql.includes('FROM pagamento_alocacao WHERE pagamento_id'))
        return Promise.resolve([
          { cobrancaId: 'charge-1', valor: '60.00' },
          { cobrancaId: 'charge-2', valor: '40.00' },
        ]);
      return Promise.resolve([]);
    });
    const manager = { query } as unknown as EntityManager;
    const db = {
      transaction: (fn: (m: EntityManager) => Promise<unknown>) => fn(manager),
    } as unknown as DataSource;
    return { service: new FinanceiroService(db, storage), query };
  }

  it('bloqueia cobranças e distribui o valor por vencimento sem exceder saldos', async () => {
    const { service, query } = setup(['60.00', '70.00']);
    await service.registarPagamento(dto, 'request-1', actor, grant);
    const lockIndex = query.mock.calls.findIndex(([sql]: [string]) =>
      sql.includes('FOR UPDATE'),
    );
    const balanceIndex = query.mock.calls.findIndex(([sql]: [string]) =>
      sql.includes('FROM vw_cobranca WHERE'),
    );
    expect(lockIndex).toBeGreaterThan(-1);
    expect(balanceIndex).toBeGreaterThan(lockIndex);
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO pagamento_alocacao'),
      ['school-1', 'payment-1', 'charge-1', '60.00'],
    );
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO pagamento_alocacao'),
      ['school-1', 'payment-1', 'charge-2', '40.00'],
    );
  });

  it('recusa valor que não cabe nas cobranças abertas', async () => {
    const { service, query } = setup(['20.00']);
    await expect(
      service.registarPagamento(dto, undefined, actor, grant),
    ).rejects.toThrow(UnprocessableEntityException);
    expect(
      query.mock.calls.some(([sql]: [string]) =>
        sql.includes('INSERT INTO pagamento ('),
      ),
    ).toBe(false);
  });

  it('recusa reutilizar chave de idempotência com outro valor', async () => {
    const { service } = setup([], {
      id: 'old-payment',
      estudanteId: 'student-1',
      filialId: 'branch-1',
      valorTotal: '50.00',
    });
    await expect(
      service.registarPagamento(dto, 'request-1', actor, grant),
    ).rejects.toThrow(ConflictException);
  });
});

describe('FinanceiroService.anular', () => {
  const cancellationGrant = {
    codigo: 'financeiro:anular',
    escopo: 'ESCOLA' as const,
    filiais: null,
  };
  it('impede anular cobrança com pagamento confirmado', async () => {
    const query = jest.fn((sql: string) => {
      if (sql.includes('FROM cobranca WHERE id=$1'))
        return Promise.resolve([{ id: 'charge-1' }]);
      if (sql.includes('FROM vw_cobranca c'))
        return Promise.resolve([
          {
            id: 'charge-1',
            filialId: 'branch-1',
            estudanteId: 'student-1',
            estado: 'ABERTA',
            valor: '100.00',
            valorPago: '40.00',
            saldo: '60.00',
          },
        ]);
      return Promise.resolve([]);
    });
    const manager = { query } as unknown as EntityManager;
    const db = {
      transaction: (fn: (m: EntityManager) => Promise<unknown>) => fn(manager),
    } as unknown as DataSource;
    await expect(
      new FinanceiroService(db, storage).anularCobranca(
        'charge-1',
        { motivo: 'Erro' },
        actor,
        cancellationGrant,
      ),
    ).rejects.toThrow(ConflictException);
    expect(
      query.mock.calls.some(([sql]: [string]) =>
        sql.includes('UPDATE cobranca'),
      ),
    ).toBe(false);
  });

  it('anula o pagamento e o recibo na mesma transação', async () => {
    const query = jest.fn((sql: string) => {
      if (sql.includes('FROM pagamento p WHERE p.id='))
        return Promise.resolve([
          {
            id: 'payment-1',
            filialId: 'branch-1',
            estudanteId: 'student-1',
            estado: sql.includes('FOR UPDATE') ? 'CONFIRMADO' : 'ANULADO',
          },
        ]);
      return Promise.resolve([]);
    });
    const manager = { query } as unknown as EntityManager;
    const db = {
      transaction: (fn: (m: EntityManager) => Promise<unknown>) => fn(manager),
    } as unknown as DataSource;
    await new FinanceiroService(db, storage).anularPagamento(
      'payment-1',
      { motivo: 'Duplicado' },
      actor,
      cancellationGrant,
    );
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining("UPDATE pagamento SET estado='ANULADO'"),
      ['payment-1', 'school-1', 'user-1', 'Duplicado'],
    );
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE documento_emitido SET anulado_em'),
      ['payment-1', 'school-1', 'user-1', 'Duplicado'],
    );
  });
});

describe('FinanceiroService.criarCobranca', () => {
  it('usa a matrícula e o preço do serviço, sem aceitar valor indicado pelo cliente', async () => {
    const query = jest.fn((sql: string) => {
      if (sql.includes('FROM matricula WHERE'))
        return Promise.resolve([
          {
            codigo: 'MAT-2026-000001',
            filialId: 'branch-1',
            estudanteId: 'student-1',
          },
        ]);
      if (sql.includes('FROM servico_cobravel WHERE'))
        return Promise.resolve([
          {
            id: 'service-1',
            nome: 'Aula extra',
            tipo: 'AULA_EXTRA',
            valor: '2500.00',
          },
        ]);
      if (sql.includes('INSERT INTO cobranca'))
        return Promise.resolve([{ id: 'charge-1' }]);
      if (sql.includes('FROM vw_cobranca c'))
        return Promise.resolve([
          { id: 'charge-1', valor: '2500.00', tipo: 'AULA_EXTRA' },
        ]);
      return Promise.resolve([]);
    });
    const manager = { query } as unknown as EntityManager;
    const db = {
      transaction: (fn: (m: EntityManager) => Promise<unknown>) => fn(manager),
    } as unknown as DataSource;
    const service = new FinanceiroService(db, storage);
    await service.criarCobranca(
      {
        matriculaId: 'enrolment-1',
        servicoId: 'service-1',
        dataVencimento: '2026-12-01',
      },
      actor,
      { codigo: 'cobranca:criar', escopo: 'ESCOLA', filiais: null },
    );
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO cobranca'),
      [
        'school-1',
        'branch-1',
        'student-1',
        'enrolment-1',
        'service-1',
        'AULA_EXTRA',
        'Aula extra',
        '2500.00',
        '2026-12-01',
        'user-1',
      ],
    );
  });
});

describe('FinanceiroService.relatorioAnual', () => {
  it('inclui os doze meses e calcula o balanço acumulado', async () => {
    const query = jest.fn((sql: string) => {
      if (sql.includes('GROUP BY x.metodo'))
        return Promise.resolve([
          { metodo: 'NUMERARIO', total: '50.00', quantidade: 1 },
        ]);
      if (sql.includes('GROUP BY x.categoria'))
        return Promise.resolve([
          { categoria: 'MATERIAL', total: '20.00', quantidade: 1 },
        ]);
      if (sql.includes('GROUP BY x.tipo')) return Promise.resolve([]);
      return Promise.resolve([]);
    });
    const service = new FinanceiroService(
      { query } as unknown as DataSource,
      storage,
    );
    jest.spyOn(service, 'resumo').mockResolvedValue({
      receitas: '50.00',
      despesas: '20.00',
      saldo: '30.00',
      emAberto: '0.00',
      emAtraso: '0.00',
      serieMensal: [{ mes: '2026-02', receitas: '50.00', despesas: '20.00' }],
    });
    const report = await service.relatorioAnual({ ano: 2026 }, actor, {
      codigo: 'financeiro_relatorio:ver',
      escopo: 'ESCOLA',
      filiais: null,
    });
    expect(report.serieMensal).toHaveLength(12);
    expect(report.serieMensal[0]).toEqual({
      mes: '2026-01',
      receitas: '0.00',
      despesas: '0.00',
      saldo: '0.00',
      saldoAcumulado: '0.00',
    });
    expect(report.serieMensal[1]).toEqual({
      mes: '2026-02',
      receitas: '50.00',
      despesas: '20.00',
      saldo: '30.00',
      saldoAcumulado: '30.00',
    });
    expect(report.serieMensal[11].saldoAcumulado).toBe('30.00');
  });
});
