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
import { PinController } from './pin.controller';
import { PinService } from './pin.service';

/** Alta y gestión de empleados y PIN de cambio rápido (B8). */
@Module({
  imports: [
    TypeOrmModule.forFeature([Membership, MembershipBranch, Role, Branch]),
    AuthModule,
    TeamModule,
    UsersModule,
  ],
  controllers: [MembersController, PinController],
  providers: [MembersService, PinService],
})
export class MembersModule {}
