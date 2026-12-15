import { UnprocessableEntityException } from '@nestjs/common';
import { FormacaoService } from './formacao.service';
import { PessoalService } from '../pessoal/pessoal.service';
import { FrotaService } from '../frota/frota.service';
import { AnexosService } from '../anexos/anexos.service';
import type { DataSource } from 'typeorm';
import type { StoragePort } from '../../infra/storage/storage.port';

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
const query = { page: 1, limit: 20, ordem: 'asc' as const };

describe('Filtros de operação', () => {
  it('limita categorias por intervalo de idade mínima', async () => {
    const db = fonte();
    await new FormacaoService(db as unknown as DataSource).categorias(
      { ...query, idadeMinimaDe: 16, idadeMinimaAte: 20 },
      actor,
    );
    expect(chamada(db, 0)[0]).toContain('idade_minima >= $2');
    expect(chamada(db, 1)[1]).toEqual(['school-id', 16, 20]);
  });
  it('filtra currículos vigentes e número mínimo de aulas', async () => {
    const db = fonte();
    await new FormacaoService(db as unknown as DataSource).curriculos(
      { ...query, vigente: 'true', minAulasTeoricas: 10 },
      actor,
    );
    expect(chamada(db, 0)[0]).toContain('vigente_desde <= CURRENT_DATE');
    expect(chamada(db, 1)[1]).toEqual(['school-id', 10]);
  });
  it('filtra preço e taxas de exame dos pacotes', async () => {
    const db = fonte();
    await new FormacaoService(db as unknown as DataSource).pacotes(
      {
        ...query,
        precoMin: '100.00',
        precoMax: '500.00',
        incluiTaxasExame: 'true',
      },
      actor,
    );
    expect(chamada(db, 0)[0]).toContain('p.preco >= $2::numeric');
    expect(chamada(db, 1)[1]).toEqual(['school-id', '100.00', '500.00', true]);
  });
  it('recusa intervalo de preços invertido', async () => {
    const db = fonte();
    await expect(
      new FormacaoService(db as unknown as DataSource).pacotes(
        { ...query, precoMin: '500.00', precoMax: '100.00' },
        actor,
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(db.query).not.toHaveBeenCalled();
  });
  it('filtra funcionários por cargo', async () => {
    const db = fonte();
    await new PessoalService(
      db as unknown as DataSource,
      {} as StoragePort,
    ).funcionarios({ ...query, cargo: 'Secretaria' }, actor);
    expect(chamada(db, 0)[0]).toContain('f.cargo ILIKE $2');
  });
  it('filtra veículos por combustível, transmissão e duplo comando', async () => {
    const db = fonte();
    await new FrotaService(
      db as unknown as DataSource,
      {} as StoragePort,
    ).veiculos(
      {
        ...query,
        combustivel: 'GASOLEO',
        transmissao: 'MANUAL',
        duplaComando: 'true',
      },
      actor,
    );
    expect(chamada(db, 0)[0]).toContain('v.dupla_comando=$4');
    expect(chamada(db, 1)[1]).toEqual(['school-id', 'GASOLEO', 'MANUAL', true]);
  });
  it('filtra tipos de documento por obrigatoriedade, validade e sensibilidade', async () => {
    const db = fonte();
    await new AnexosService(db as unknown as DataSource).tipos(
      {
        ...query,
        obrigatorio: 'true',
        temValidade: 'false',
        sensivel: 'true',
      },
      actor,
    );
    expect(chamada(db, 0)[0]).toContain('sensivel=$4');
    expect(chamada(db, 1)[1]).toEqual(['school-id', true, false, true]);
  });
});
