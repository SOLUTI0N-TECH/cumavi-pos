import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { envs } from '../config/envs.config';
import { TeamModule } from '../team/team.module';
import { UsersModule } from '../users/users.module';
import { AuthController, MePasswordController } from './auth.controller';
import { AuthService } from './auth.service';
import { RefreshToken } from './entities/refresh-token.entity';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { PasswordService } from './password.service';
import { TokenService } from './token.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([RefreshToken]),
    JwtModule.register({
      secret: envs.JWT_ACCESS_SECRET,
      signOptions: { algorithm: 'HS256' },
      verifyOptions: { algorithms: ['HS256'] },
    }),
    UsersModule,
    TeamModule,
  ],
  controllers: [AuthController, MePasswordController],
  providers: [AuthService, TokenService, PasswordService, JwtAuthGuard],
  exports: [
    JwtAuthGuard,
    TokenService,
    PasswordService,
    AuthService,
    JwtModule,
  ],
})
export class AuthModule {}
