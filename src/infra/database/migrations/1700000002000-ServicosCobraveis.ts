import { MigrationInterface, QueryRunner } from 'typeorm';

export class ServicosCobraveis1700000002000 implements MigrationInterface {
  name = 'ServicosCobraveis1700000002000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE IF NOT EXISTS servico_cobravel (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      escola_id uuid NOT NULL REFERENCES escola(id),
      codigo varchar(30) NOT NULL,
      nome varchar(150) NOT NULL,
      tipo varchar(12) NOT NULL,
      valor numeric(14,2) NOT NULL,
      ativo boolean NOT NULL DEFAULT true,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now(),
      eliminado_em timestamptz,
      CONSTRAINT ck_servico_cobravel_tipo CHECK (tipo IN ('TAXA_EXAME','AULA_EXTRA','MATERIAL','SEGUNDA_VIA','OUTRO')),
      CONSTRAINT ck_servico_cobravel_valor CHECK (valor > 0)
    )`);
    await q.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS ux_servico_cobravel_codigo ON servico_cobravel (escola_id, upper(codigo)) WHERE eliminado_em IS NULL`,
    );
    await q.query(
      `DROP TRIGGER IF EXISTS trg_servico_cobravel_atualizado_em ON servico_cobravel`,
    );
    await q.query(
      `CREATE TRIGGER trg_servico_cobravel_atualizado_em BEFORE UPDATE ON servico_cobravel FOR EACH ROW EXECUTE FUNCTION trg_set_atualizado_em()`,
    );
    await q.query(
      `ALTER TABLE cobranca ADD COLUMN IF NOT EXISTS servico_id uuid REFERENCES servico_cobravel(id)`,
    );
    await q.query(
      `CREATE INDEX IF NOT EXISTS ix_cobranca_servico ON cobranca (servico_id) WHERE servico_id IS NOT NULL`,
    );
    await q.query(`INSERT INTO permissao (codigo,modulo,descricao,sensivel) VALUES
      ('servico:ver','financeiro','Ver serviços cobrados',false),
      ('servico:gerir','financeiro','Gerir serviços cobrados e preços',true)
      ON CONFLICT (codigo) DO NOTHING`);
    await q.query(`INSERT INTO perfil_modelo_permissao (perfil_modelo_chave,permissao_id,escopo)
      SELECT pm.chave,p.id,CASE WHEN pm.chave='GESTOR_FILIAL' OR pm.chave='SECRETARIA' THEN 'FILIAL' ELSE 'ESCOLA' END
      FROM perfil_modelo pm CROSS JOIN permissao p
      WHERE (pm.chave IN ('ADMINISTRADOR','FINANCEIRO') AND p.codigo IN ('servico:ver','servico:gerir'))
         OR (pm.chave IN ('GESTOR_FILIAL','SECRETARIA') AND p.codigo='servico:ver')
      ON CONFLICT DO NOTHING`);
    await q.query(`INSERT INTO perfil_permissao (perfil_id,permissao_id,escopo)
      SELECT pf.id,p.id,CASE WHEN pf.chave IN ('GESTOR_FILIAL','SECRETARIA') THEN 'FILIAL' ELSE 'ESCOLA' END
      FROM perfil pf CROSS JOIN permissao p
      WHERE pf.eliminado_em IS NULL AND
        ((pf.chave IN ('ADMINISTRADOR','FINANCEIRO') AND p.codigo IN ('servico:ver','servico:gerir'))
         OR (pf.chave IN ('GESTOR_FILIAL','SECRETARIA') AND p.codigo='servico:ver'))
      ON CONFLICT DO NOTHING`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP INDEX IF EXISTS ix_cobranca_servico`);
    await q.query(`ALTER TABLE cobranca DROP COLUMN IF EXISTS servico_id`);
    await q.query(`DROP TABLE IF EXISTS servico_cobravel`);
    await q.query(
      `DELETE FROM permissao WHERE codigo IN ('servico:ver','servico:gerir')`,
    );
  }
}
