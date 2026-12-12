import { join } from 'path';
import { DataSource, DataSourceOptions } from 'typeorm';
import { envs } from '../config/envs.config';

// Imports relativos en este archivo: lo usan el CLI de TypeORM y los seeders
// con ts-node, que no resuelven rutas `src/...`.
export const dataSourceOptions: DataSourceOptions = {
  type: 'postgres',
  host: envs.DB_HOST,
  port: envs.DB_PORT,
  database: envs.DB_NAME,
  username: envs.DB_USERNAME,
  password: envs.DB_PASSWORD,
  ssl: envs.isProduction ? { rejectUnauthorized: false } : false,
  // gen_random_uuid() viene en Postgres 13+
  uuidExtension: 'pgcrypto',
  entities: [join(__dirname, '/../**/*.entity{.ts,.js}')],
  migrations: [join(__dirname, '/migrations/*{.ts,.js}')],
  migrationsTableName: 'migrations',
  synchronize: false,
};

const dataSource = new DataSource(dataSourceOptions);
export default dataSource;
