import { DataSource } from 'typeorm';
import { syncPermissionCatalog } from '../../team/permission-catalog.sync';
import { ISeeder } from './seeder.interface';

/** Catálogo de permisos (también se sincroniza al arrancar la API). */
export class PermissionSeeder implements ISeeder {
  constructor(private readonly dataSource: DataSource) {}

  async run(): Promise<void> {
    const { upserted, orphaned } = await syncPermissionCatalog(
      this.dataSource.manager,
    );
    console.log(`  ${upserted} permissions synced`);
    if (orphaned.length) {
      console.warn(`  Not in catalog anymore: ${orphaned.join(', ')}`);
    }
  }
}
