import { Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { Branch } from '../../business/entities/branch.entity';
import { Membership } from './membership.entity';

/** Sucursales permitidas (se ignora si la membresía tiene `all_branches`). */
@Entity({ name: 'membership_branches' })
export class MembershipBranch {
  @PrimaryColumn('uuid')
  membership_id: string;

  @PrimaryColumn('uuid')
  branch_id: string;

  @ManyToOne(() => Membership, (membership) => membership.branches, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({
    name: 'membership_id',
    foreignKeyConstraintName: 'FK_membership_branches_membership',
  })
  membership: Membership;

  @ManyToOne(() => Branch, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'branch_id',
    foreignKeyConstraintName: 'FK_membership_branches_branch',
  })
  branch: Branch;
}
