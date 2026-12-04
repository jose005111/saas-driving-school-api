import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { UtilizadorAutenticado } from '../../common/guards/jwt-auth.guard';
import { Concessao } from '../acesso/resolver-permissoes';
import { garantirEscopoEscrita } from '../../common/tenant/aplicar-escopo';
import { estudanteProprio } from '../../common/tenant/propriedade';

export type TipoExame = 'TEORICO' | 'PRATICO';
export interface BloqueioExame {
  codigo: string;
  mensagem: string;
}

interface ProgressoExame {
  estudanteId: string;
  filialId: string;
  estado: string;
  aulasTeoricasMinimas: number;
  aulasTeoricasFrequentadas: number;
  aulasPraticasMinimas: number;
  aulasPraticasRealizadas: number;
  exameTeoricoAprovado: boolean;
}

@Injectable()
export class ElegibilidadeService {
  constructor(private readonly db: DataSource) {}

  async verificar(
    matriculaId: string,
    tipo: TipoExame,
    actor: UtilizadorAutenticado,
    concessao?: Concessao,
    manager: DataSource | EntityManager = this.db,
  ) {
    const rows = await manager.query<ProgressoExame[]>(
      `SELECT p.estudante_id AS "estudanteId", m.filial_id AS "filialId",
              p.estado, p.aulas_teoricas_minimas AS "aulasTeoricasMinimas",
              p.aulas_teoricas_frequentadas AS "aulasTeoricasFrequentadas",
              p.aulas_praticas_minimas AS "aulasPraticasMinimas",
              p.aulas_praticas_realizadas AS "aulasPraticasRealizadas",
              p.exame_teorico_aprovado AS "exameTeoricoAprovado"
       FROM vw_progresso_matricula p
       JOIN matricula m ON m.id=p.matricula_id AND m.escola_id=p.escola_id
       WHERE p.matricula_id=$1 AND p.escola_id=$2 AND m.eliminado_em IS NULL`,
      [matriculaId, actor.escolaId],
    );
    if (!rows.length) throw new NotFoundException('Matrícula não encontrada');
    const progresso = rows[0];
    if (concessao) {
      const proprio =
        concessao.escopo === 'PROPRIO' &&
        (await estudanteProprio(manager, progresso.estudanteId, actor.id));
      garantirEscopoEscrita(concessao, progresso.filialId, proprio);
    }

    const bloqueios: BloqueioExame[] = [];
    if (progresso.estado !== 'ATIVA')
      bloqueios.push({
        codigo: 'MATRICULA_INATIVA',
        mensagem: 'A matrícula tem de estar ativa.',
      });
    const teoricasEmFalta = Math.max(
      0,
      Number(progresso.aulasTeoricasMinimas) -
        Number(progresso.aulasTeoricasFrequentadas),
    );
    if (teoricasEmFalta)
      bloqueios.push({
        codigo: 'AULAS_TEORICAS_INSUFICIENTES',
        mensagem: `Faltam ${teoricasEmFalta} aulas teóricas.`,
      });
    if (tipo === 'PRATICO') {
      const praticasEmFalta = Math.max(
        0,
        Number(progresso.aulasPraticasMinimas) -
          Number(progresso.aulasPraticasRealizadas),
      );
      if (praticasEmFalta)
        bloqueios.push({
          codigo: 'AULAS_PRATICAS_INSUFICIENTES',
          mensagem: `Faltam ${praticasEmFalta} aulas práticas.`,
        });
      if (!progresso.exameTeoricoAprovado)
        bloqueios.push({
          codigo: 'EXAME_TEORICO_PENDENTE',
          mensagem: 'É necessária aprovação no exame teórico.',
        });
    }

    const [documentos] = await manager.query<{ emFalta: string }[]>(
      `SELECT COUNT(*) AS "emFalta" FROM tipo_documento t
       WHERE t.escola_id=$1 AND t.aplica_a='ESTUDANTE'
         AND t.ativo=true AND t.obrigatorio=true
         AND NOT EXISTS (
           SELECT 1 FROM anexo a
           WHERE a.escola_id=t.escola_id AND a.estudante_id=$2
             AND a.tipo_documento_id=t.id AND a.estado='VALIDADO'
             AND a.eliminado_em IS NULL
             AND (a.validade IS NULL OR a.validade >= f_hoje())
             AND (t.tem_validade=false OR a.validade IS NOT NULL)
         )`,
      [actor.escolaId, progresso.estudanteId],
    );
    if (Number(documentos.emFalta))
      bloqueios.push({
        codigo: 'DOCUMENTOS_EM_FALTA',
        mensagem: `Faltam ${documentos.emFalta} documentos obrigatórios validados.`,
      });

    const [divida] = await manager.query<{ total: string }[]>(
      `SELECT COUNT(*) AS total FROM vw_cobranca
       WHERE escola_id=$1 AND estudante_id=$2 AND situacao='EM_ATRASO'`,
      [actor.escolaId, progresso.estudanteId],
    );
    if (Number(divida.total))
      bloqueios.push({
        codigo: 'PAGAMENTO_EM_ATRASO',
        mensagem: 'Existem cobranças em atraso.',
      });
    return { tipo, elegivel: bloqueios.length === 0, bloqueios };
  }
}
