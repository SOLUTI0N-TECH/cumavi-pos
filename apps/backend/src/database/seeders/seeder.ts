import { DataSource } from 'typeorm';
import DataSourceConfig from '../datasource.config';
import { PermissionSeeder } from './permission.seeder';
import { PlatformSeeder } from './platform.seeder';
import { ISeeder } from './seeder.interface';

/** Seeders base, en orden. El negocio de demo va aparte: `npm run seed:demo`. */
const seeders: Record<string, new (dataSource: DataSource) => ISeeder> = {
  PermissionSeeder,
  PlatformSeeder,
};

void (async () => {
  const seederName = process.argv[2];
  if (seederName && !seeders[seederName]) {
    console.error(`Seeder "${seederName}" not found.`);
    console.error('Available seeders:', Object.keys(seeders).join(', '));
    process.exit(1);
  }

  const dataSource = await DataSourceConfig.initialize();
  try {
    const names = seederName ? [seederName] : Object.keys(seeders);
    for (const name of names) {
      console.log(`Running ${name}...`);
      await new seeders[name](dataSource).run();
    }
    console.log('Seeding complete');
  } catch (error) {
    console.error('Seeding failed:', error);
    process.exitCode = 1;
  } finally {
    await dataSource.destroy();
  }
})();
