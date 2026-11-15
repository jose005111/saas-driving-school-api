import { MigrationInterface, QueryRunner } from 'typeorm';

export class FotosVeiculosFuncionarios1700000001000 implements MigrationInterface {
  name = 'FotosVeiculosFuncionarios1700000001000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE veiculo ADD COLUMN IF NOT EXISTS foto_key varchar(400)',
    );
    await queryRunner.query(
      'ALTER TABLE funcionario ADD COLUMN IF NOT EXISTS foto_key varchar(400)',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE funcionario DROP COLUMN IF EXISTS foto_key',
    );
    await queryRunner.query(
      'ALTER TABLE veiculo DROP COLUMN IF EXISTS foto_key',
    );
  }
}
