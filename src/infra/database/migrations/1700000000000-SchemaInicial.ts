import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MigrationInterface, QueryRunner } from 'typeorm';

export class SchemaInicial1700000000000 implements MigrationInterface {
  name = 'SchemaInicial1700000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    const sql = readFileSync(
      join(process.cwd(), 'src', 'database', 'schema.sql'),
      'utf8',
    );
    await queryRunner.query(sql);
  }

  async down(): Promise<void> {
    return Promise.reject(
      new Error(
        'Reversão do schema inicial não suportada. Recrie a base de dados.',
      ),
    );
  }
}
