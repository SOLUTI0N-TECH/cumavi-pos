import { Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { Permission } from './permission.entity';
import { Role } from './role.entity';

@Entity({ name: 'role_permissions' })
export class RolePermission {
  @PrimaryColumn('uuid')
  role_id: string;

  @PrimaryColumn({ type: 'varchar', length: 60 })
  permission_key: string;

  @ManyToOne(() => Role, (role) => role.role_permissions, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({
    name: 'role_id',
    foreignKeyConstraintName: 'FK_role_permissions_role',
  })
  role: Role;

  @ManyToOne(() => Permission, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'permission_key',
    referencedColumnName: 'key',
    foreignKeyConstraintName: 'FK_role_permissions_permission',
  })
  permission: Permission;
}
