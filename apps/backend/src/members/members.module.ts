import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { Branch } from '../business/entities/branch.entity';
import { MembershipBranch } from '../team/entities/membership-branch.entity';
import { Membership } from '../team/entities/membership.entity';
import { Role } from '../team/entities/role.entity';
import { TeamModule } from '../team/team.module';
import { UsersModule } from '../users/users.module';
import { MembersController } from './members.controller';
import { MembersService } from './members.service';

/** Alta y gestión de empleados (B8 mínimo). */
@Module({
  imports: [
    TypeOrmModule.forFeature([Membership, MembershipBranch, Role, Branch]),
    AuthModule,
    TeamModule,
    UsersModule,
  ],
  controllers: [MembersController],
  providers: [MembersService],
})
export class MembersModule {}
