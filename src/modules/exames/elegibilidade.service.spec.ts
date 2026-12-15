import { NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ElegibilidadeService } from './elegibilidade.service';

const actor = {
  id: 'utilizador-1',
  escolaId: 'escola-1',
  tipo: 'ESCOLA' as const,
  permVersion: 1,
};

const progresso = {
  estudanteId: 'estudante-1',
  filialId: 'filial-1',
  estado: 'ATIVA',
  aulasTeoricasMinimas: 10,
  aulasTeoricasFrequentadas: 10,
  aulasPraticasMinimas: 5,
  aulasPraticasRealizadas: 5,
  exameTeoricoAprovado: true,
};

describe('ElegibilidadeService', () => {
  function preparar(p = progresso, documentos = '0', dividas = '0') {
    const query = jest
      .fn()
      .mockResolvedValueOnce([p])
      .mockResolvedValueOnce([{ emFalta: documentos }])
      .mockResolvedValueOnce([{ total: dividas }]);
    return {
      service: new ElegibilidadeService({ query } as unknown as DataSource),
      query,
    };
  }

  it('aceita matrícula ativa com requisitos completos', async () => {
    const { service, query } = preparar();
    await expect(
      service.verificar('matricula-1', 'PRATICO', actor),
    ).resolves.toEqual({ tipo: 'PRATICO', elegivel: true, bloqueios: [] });
    expect(query).toHaveBeenCalledTimes(3);
    expect(query).toHaveBeenNthCalledWith(2, expect.any(String), [
      'escola-1',
      'estudante-1',
    ]);
  });

  it('explica todos os bloqueios do exame prático', async () => {
    const { service } = preparar(
      {
        ...progresso,
        estado: 'SUSPENSA',
        aulasTeoricasFrequentadas: 6,
        aulasPraticasRealizadas: 3,
        exameTeoricoAprovado: false,
      },
      '2',
      '1',
    );
    const resultado = await service.verificar('matricula-1', 'PRATICO', actor);
    expect(resultado.elegivel).toBe(false);
    expect(resultado.bloqueios.map((b) => b.codigo)).toEqual([
      'MATRICULA_INATIVA',
      'AULAS_TEORICAS_INSUFICIENTES',
      'AULAS_PRATICAS_INSUFICIENTES',
      'EXAME_TEORICO_PENDENTE',
      'DOCUMENTOS_EM_FALTA',
      'PAGAMENTO_EM_ATRASO',
    ]);
  });

  it('oculta matrícula fora das filiais permitidas', async () => {
    const query = jest.fn().mockResolvedValueOnce([progresso]);
    const service = new ElegibilidadeService({
      query,
    } as unknown as DataSource);
    await expect(
      service.verificar('matricula-1', 'TEORICO', actor, {
        codigo: 'exame:ver',
        escopo: 'FILIAL',
        filiais: ['filial-2'],
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(query).toHaveBeenCalledTimes(1);
  });
});
