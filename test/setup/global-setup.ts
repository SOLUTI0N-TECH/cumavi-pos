// `./env` primero: fija la base de pruebas antes de cargar la configuración.
import './env';
import { DataSource } from 'typeorm';
import { dataSourceOptions } from '../../src/database/datasource.config';

/** Base de pruebas desde cero: borra el esquema y corre todas las migraciones. */
export default async function globalSetup() {
  const dataSource = new DataSource(dataSourceOptions);
  await dataSource.initialize();
  try {
    await dataSource.query('DROP SCHEMA IF EXISTS public CASCADE');
    await dataSource.query('CREATE SCHEMA public');
    await dataSource.runMigrations({ transaction: 'each' });
  } finally {
    await dataSource.destroy();
  }
}
