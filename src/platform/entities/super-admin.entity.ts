import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { TimestampedEntity } from '../../common/database/base.entity';
import { User } from '../../users/entities/user.entity';

// Modelo de superadmin de LaCase (src/superadmin/entities), con permisos por
// clave en lugar de id.

@Entity({ name: 'super_admin_permissions' })
export class SuperAdminPermission {
  @PrimaryColumn({ type: 'varchar', length: 60 })
  key: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  description: string | null;
}

@Entity({ name: 'super_admin_roles' })
@Unique('UQ_super_admin_roles_name', ['name'])
export class SuperAdminRole extends TimestampedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 60 })
  name: string;

  @OneToMany(() => SuperAdminRolePermission, (rp) => rp.role)
  role_permissions: SuperAdminRolePermission[];
}

@Entity({ name: 'super_admin_role_permissions' })
export class SuperAdminRolePermission {
  @PrimaryColumn('uuid')
  role_id: string;

  @PrimaryColumn({ type: 'varchar', length: 60 })
  permission_key: string;

  @ManyToOne(() => SuperAdminRole, (role) => role.role_permissions, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({
    name: 'role_id',
    foreignKeyConstraintName: 'FK_super_admin_role_permissions_role',
  })
  role: SuperAdminRole;

  @ManyToOne(() => SuperAdminPermission, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'permission_key',
    referencedColumnName: 'key',
    foreignKeyConstraintName: 'FK_super_admin_role_permissions_permission',
  })
  permission: SuperAdminPermission;
}

@Entity({ name: 'super_admins' })
@Unique('UQ_super_admins_user', ['user_id'])
export class SuperAdmin extends TimestampedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  user_id: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'FK_super_admins_user',
  })
  user: User;

  @Column({ type: 'uuid' })
  role_id: string;

  @ManyToOne(() => SuperAdminRole, { onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'role_id',
    foreignKeyConstraintName: 'FK_super_admins_role',
  })
  role: SuperAdminRole;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;
}
