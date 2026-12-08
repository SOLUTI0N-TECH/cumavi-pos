import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { TimestampedEntity } from '../../common/database/base.entity';
import { Business } from '../../business/entities/business.entity';
import type { RoleTemplate } from '../permission-catalog';
import { RolePermission } from './role-permission.entity';

/** Rol de un negocio; nace de una plantilla y se puede editar. */
@Entity({ name: 'roles' })
@Unique('UQ_roles_business_name', ['business_id', 'name_normalized'])
export class Role extends TimestampedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  business_id: string;

  @ManyToOne(() => Business, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'business_id',
    foreignKeyConstraintName: 'FK_roles_business',
  })
  business: Business;

  @Column({ type: 'varchar', length: 30, nullable: true })
  template_key: RoleTemplate['key'] | null;

  @Column({ type: 'varchar', length: 50 })
  name: string;

  @Column({ type: 'varchar', length: 50 })
  name_normalized: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  description: string | null;

  /** Creado desde plantilla: se edita pero no se borra. */
  @Column({ type: 'boolean', default: false })
  is_system: boolean;

  @OneToMany(() => RolePermission, (rp) => rp.role)
  role_permissions: RolePermission[];
}
