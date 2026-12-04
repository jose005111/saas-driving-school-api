import { MigrationInterface, QueryRunner } from 'typeorm';

export class ServicosNaMatricula1700000003000 implements MigrationInterface {
  name = 'ServicosNaMatricula1700000003000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE servico_cobravel ADD COLUMN IF NOT EXISTS cobrar_na_matricula boolean NOT NULL DEFAULT false`,
    );
    await q.query(
      `ALTER TABLE cobranca ADD COLUMN IF NOT EXISTS origem varchar(10) NOT NULL DEFAULT 'MANUAL'`,
    );
    await q.query(
      `UPDATE cobranca SET origem='PACOTE' WHERE tipo='PACOTE' AND origem='MANUAL'`,
    );
    await q.query(
      `UPDATE cobranca SET origem='EXAME' WHERE id IN (SELECT cobranca_id FROM inscricao_exame WHERE cobranca_id IS NOT NULL) AND origem='MANUAL'`,
    );
    await q.query(
      `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='ck_cobranca_origem') THEN ALTER TABLE cobranca ADD CONSTRAINT ck_cobranca_origem CHECK (origem IN ('MANUAL','MATRICULA','EXAME','PACOTE')); END IF; END $$`,
    );
    await q.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS ux_cobranca_servico_matricula_automatico ON cobranca (matricula_id,servico_id) WHERE origem='MATRICULA' AND estado='ABERTA'`,
    );
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(
      `DROP INDEX IF EXISTS ux_cobranca_servico_matricula_automatico`,
    );
    await q.query(`ALTER TABLE cobranca DROP COLUMN IF EXISTS origem`);
    await q.query(
      `ALTER TABLE servico_cobravel DROP COLUMN IF EXISTS cobrar_na_matricula`,
    );
  }
}
