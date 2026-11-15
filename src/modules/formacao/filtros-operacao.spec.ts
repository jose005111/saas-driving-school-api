import { UnprocessableEntityException } from '@nestjs/common';
import { FormacaoService } from './formacao.service';
import { PessoalService } from '../pessoal/pessoal.service';
import { FrotaService } from '../frota/frota.service';
import { AnexosService } from '../anexos/anexos.service';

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
const query = { page: 1, limit: 20, ordem: 'asc' as const };

describe('Filtros de operação', () => {
  it('limita categorias por intervalo de idade mínima', async () => {
    const db = fonte();
    await new FormacaoService(db as any).categorias(
      { ...query, idadeMinimaDe: 16, idadeMinimaAte: 20 } as any,
      actor,
    );
    expect(db.query.mock.calls[0][0]).toContain('idade_minima >= $2');
    expect(db.query.mock.calls[1][1]).toEqual(['school-id', 16, 20]);
  });
  it('filtra currículos vigentes e número mínimo de aulas', async () => {
    const db = fonte();
    await new FormacaoService(db as any).curriculos(
      { ...query, vigente: 'true', minAulasTeoricas: 10 } as any,
      actor,
    );
    expect(db.query.mock.calls[0][0]).toContain(
      'vigente_desde <= CURRENT_DATE',
    );
    expect(db.query.mock.calls[1][1]).toEqual(['school-id', 10]);
  });
  it('filtra preço e taxas de exame dos pacotes', async () => {
    const db = fonte();
    await new FormacaoService(db as any).pacotes(
      {
        ...query,
        precoMin: '100.00',
        precoMax: '500.00',
        incluiTaxasExame: 'true',
      } as any,
      actor,
    );
    expect(db.query.mock.calls[0][0]).toContain('p.preco >= $2::numeric');
    expect(db.query.mock.calls[1][1]).toEqual([
      'school-id',
      '100.00',
      '500.00',
      true,
    ]);
  });
  it('recusa intervalo de preços invertido', async () => {
    const db = fonte();
    await expect(
      new FormacaoService(db as any).pacotes(
        { ...query, precoMin: '500.00', precoMax: '100.00' } as any,
        actor,
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(db.query).not.toHaveBeenCalled();
  });
  it('filtra funcionários por cargo', async () => {
    const db = fonte();
    await new PessoalService(db as any, {} as any).funcionarios(
      { ...query, cargo: 'Secretaria' } as any,
      actor,
    );
    expect(db.query.mock.calls[0][0]).toContain('f.cargo ILIKE $2');
  });
  it('filtra veículos por combustível, transmissão e duplo comando', async () => {
    const db = fonte();
    await new FrotaService(db as any, {} as any).veiculos(
      {
        ...query,
        combustivel: 'GASOLEO',
        transmissao: 'MANUAL',
        duplaComando: 'true',
      } as any,
      actor,
    );
    expect(db.query.mock.calls[0][0]).toContain('v.dupla_comando=$4');
    expect(db.query.mock.calls[1][1]).toEqual([
      'school-id',
      'GASOLEO',
      'MANUAL',
      true,
    ]);
  });
  it('filtra tipos de documento por obrigatoriedade, validade e sensibilidade', async () => {
    const db = fonte();
    await new AnexosService(db as any).tipos(
      {
        ...query,
        obrigatorio: 'true',
        temValidade: 'false',
        sensivel: 'true',
      } as any,
      actor,
    );
    expect(db.query.mock.calls[0][0]).toContain('sensivel=$4');
    expect(db.query.mock.calls[1][1]).toEqual(['school-id', true, false, true]);
  });
});
