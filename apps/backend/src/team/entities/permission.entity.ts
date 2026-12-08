import { Column, Entity, PrimaryColumn } from 'typeorm';

/** Catálogo global (se sincroniza desde `permission-catalog.ts`). */
@Entity({ name: 'permissions' })
export class Permission {
  /** `recurso.acción`, ej. `sale.cancel`. */
  @PrimaryColumn({ type: 'varchar', length: 60 })
  key: string;

  @Column({ type: 'varchar', length: 30 })
  module: string;

  /** `business` | `branch` */
  @Column({ type: 'varchar', length: 10 })
  scope: string;

  @Column({ type: 'varchar', length: 200 })
  description: string;

  @Column({ type: 'boolean', default: false })
  is_sensitive: boolean;
}
