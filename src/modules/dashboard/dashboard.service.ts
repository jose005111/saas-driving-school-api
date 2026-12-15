import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { UtilizadorAutenticado } from '../../common/guards/jwt-auth.guard';
import type { Concessao } from '../acesso/resolver-permissoes';

@Injectable()
export class DashboardService {
  constructor(private readonly db: DataSource) {}

  async obter(actor: UtilizadorAutenticado, concessao?: Concessao) {
    if (
      !actor.escolaId ||
      !concessao ||
      !['ESCOLA', 'FILIAL'].includes(concessao.escopo)
    )
      throw new NotFoundException();
    const filiais =
      concessao.escopo === 'FILIAL' ? (concessao.filiais ?? []) : null;
    const params = [actor.escolaId, filiais];
    const filial = (alias: string) =>
      ` AND ($2::uuid[] IS NULL OR ${alias}.filial_id = ANY($2::uuid[]))`;
    const limitesDia = `WITH limites_dia AS (
      SELECT ((now() AT TIME ZONE fuso)::date::timestamp AT TIME ZONE fuso) AS inicio,
             (((now() AT TIME ZONE fuso)::date + 1)::timestamp AT TIME ZONE fuso) AS fim,
             (date_trunc('month', now() AT TIME ZONE fuso) AT TIME ZONE fuso) AS inicio_mes,
             (date_trunc('month', now() AT TIME ZONE fuso) + interval '1 month') AT TIME ZONE fuso AS fim_mes
      FROM (SELECT COALESCE((SELECT fuso_horario FROM escola_identidade WHERE escola_id=$1),
                            'Africa/Luanda') AS fuso) cfg
    )`;
    const aulaHoje = `a.inicio >= (SELECT inicio FROM limites_dia)
      AND a.inicio < (SELECT fim FROM limites_dia)`;
    const [indicadores] = await this.db.query<
      Array<{
        estudantesAtivos: number;
        turmasEmCurso: number;
        aulasHoje: number;
        recebidoMes: string;
        valorEmAtraso: string;
        documentosAExpirar: number;
        cobrancasEmAtraso: number;
        turmasSemInstrutor: number;
        licencasAExpirar: number;
      }>
    >(
      `${limitesDia} SELECT
        (SELECT count(*)::int FROM estudante e WHERE e.escola_id=$1 AND e.eliminado_em IS NULL AND e.estado='ATIVO'${filial('e')}) AS "estudantesAtivos",
        (SELECT count(*)::int FROM turma t WHERE t.escola_id=$1 AND t.eliminado_em IS NULL AND t.estado='EM_CURSO'${filial('t')}) AS "turmasEmCurso",
        (SELECT count(*)::int FROM aula_pratica a WHERE a.escola_id=$1 AND ${aulaHoje}${filial('a')}) AS "aulasHoje",
        (SELECT coalesce(sum(p.valor_total),0)::numeric(14,2)::text FROM pagamento p WHERE p.escola_id=$1 AND p.estado='CONFIRMADO' AND p.data_pagamento >= (SELECT inicio_mes FROM limites_dia) AND p.data_pagamento < (SELECT fim_mes FROM limites_dia)${filial('p')}) AS "recebidoMes",
        (SELECT coalesce(sum(c.saldo),0)::numeric(14,2)::text FROM vw_cobranca c WHERE c.escola_id=$1 AND c.situacao='EM_ATRASO'${filial('c')}) AS "valorEmAtraso",
        (SELECT count(*)::int FROM anexo x LEFT JOIN estudante e ON e.id=x.estudante_id LEFT JOIN instrutor i ON i.id=x.instrutor_id LEFT JOIN veiculo v ON v.id=x.veiculo_id WHERE x.escola_id=$1 AND x.eliminado_em IS NULL AND x.estado='VALIDADO' AND x.validade BETWEEN f_hoje() AND f_hoje()+interval '30 days' AND ($2::uuid[] IS NULL OR coalesce(e.filial_id,i.filial_id,v.filial_id)=ANY($2::uuid[]))) AS "documentosAExpirar",
        (SELECT count(*)::int FROM vw_cobranca c WHERE c.escola_id=$1 AND c.situacao='EM_ATRASO'${filial('c')}) AS "cobrancasEmAtraso",
        (SELECT count(*)::int FROM turma t WHERE t.escola_id=$1 AND t.eliminado_em IS NULL AND t.estado IN ('PLANEADA','ABERTA','EM_CURSO') AND t.instrutor_responsavel_id IS NULL${filial('t')}) AS "turmasSemInstrutor",
        (SELECT count(*)::int FROM instrutor i WHERE i.escola_id=$1 AND i.eliminado_em IS NULL AND i.licenca_validade BETWEEN f_hoje() AND f_hoje()+interval '30 days'${filial('i')}) AS "licencasAExpirar"`,
      params,
    );
    const hoje = await this.db.query<
      Array<{
        id: string;
        inicio: string;
        estado: string;
        estudanteNome: string;
        instrutorNome: string;
        veiculo: string;
      }>
    >(
      `${limitesDia} SELECT a.id,a.inicio,a.estado,e.nome_completo AS "estudanteNome",
              i.nome_completo AS "instrutorNome",v.placa AS veiculo
       FROM aula_pratica a JOIN matricula m ON m.id=a.matricula_id
       JOIN estudante e ON e.id=m.estudante_id
       JOIN instrutor i ON i.id=a.instrutor_id JOIN veiculo v ON v.id=a.veiculo_id
       WHERE a.escola_id=$1 AND ${aulaHoje}${filial('a')}
       ORDER BY a.inicio,a.id LIMIT 20`,
      params,
    );
    return {
      indicadores,
      hoje,
      atencao: {
        documentosAExpirar: indicadores.documentosAExpirar,
        cobrancasEmAtraso: indicadores.cobrancasEmAtraso,
        turmasSemInstrutor: indicadores.turmasSemInstrutor,
        licencasAExpirar: indicadores.licencasAExpirar,
      },
    };
  }
}
