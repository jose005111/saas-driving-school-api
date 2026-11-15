import { DataSource, EntityManager } from 'typeorm';

type Manager = DataSource | EntityManager;

export function sqlEstudanteProprio(
  aliasEstudante: string,
  indice: number,
): string {
  return `(
    EXISTS (SELECT 1 FROM estudante pe WHERE pe.id=${aliasEstudante}.id AND pe.utilizador_id=$${indice})
    OR EXISTS (
      SELECT 1 FROM matricula pm
      JOIN matricula_turma pmt ON pmt.matricula_id=pm.id AND pmt.saida_em IS NULL
      JOIN turma pt ON pt.id=pmt.turma_id
      JOIN instrutor pi ON pi.id=pt.instrutor_responsavel_id AND pi.utilizador_id=$${indice}
      WHERE pm.estudante_id=${aliasEstudante}.id AND pm.eliminado_em IS NULL
    )
    OR EXISTS (
      SELECT 1 FROM aula_teorica pat
      JOIN instrutor pati ON pati.id=pat.instrutor_id AND pati.utilizador_id=$${indice}
      JOIN matricula_turma pmat ON pmat.turma_id=pat.turma_id AND pmat.saida_em IS NULL
      JOIN matricula pmt2 ON pmt2.id=pmat.matricula_id
      WHERE pmt2.estudante_id=${aliasEstudante}.id
    )
    OR EXISTS (
      SELECT 1 FROM aula_pratica pap
      JOIN instrutor papi ON papi.id=pap.instrutor_id AND papi.utilizador_id=$${indice}
      JOIN matricula pmp ON pmp.id=pap.matricula_id
      WHERE pmp.estudante_id=${aliasEstudante}.id
    )
  )`;
}

export async function estudanteProprio(
  m: Manager,
  estudanteId: string,
  utilizadorId: string,
): Promise<boolean> {
  const rows = await m.query<{ x: number }[]>(
    `WITH pe0 AS (SELECT $1::uuid AS id)
     SELECT 1 AS x WHERE ${sqlEstudanteProprio('pe0', 2)}`,
    [estudanteId, utilizadorId],
  );
  return rows.length > 0;
}
