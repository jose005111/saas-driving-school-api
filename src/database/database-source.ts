import 'reflect-metadata';
import { config } from 'dotenv';
import { DataSource } from 'typeorm';
import { join } from 'node:path';
import databaseConfig from '../config/database.config';
config({ path: '.env.dev' });
export default new DataSource({
  ...databaseConfig(),
  entities: [
    join(__dirname, '..', 'modules', '**', '*.entity.{ts,js}'),
    join(__dirname, '..', 'modules', '**', '*.view.{ts,js}'),
  ],
  migrations: [
    join(__dirname, '..', 'infra', 'database', 'migrations', '*.{ts,js}'),
  ],
  migrationsTableName: 'migrations',
});
