import {
  Controller,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AuthService } from '../auth/auth.service';
import { CurrentUser } from '../common/tenancy/tenancy.decorators';
import type { AuthUser } from '../common/tenancy/tenant-context';
import { PLATFORM_PERMISSIONS } from './platform.constants';
import { RequirePlatformPermission } from './super-admin.guard';

@ApiTags('admin')
@Controller('admin/users')
export class AdminUsersController {
  constructor(private readonly auth: AuthService) {}

  /**
   * Contraseña temporal para un usuario que olvidó la suya (sin correos de
   * recuperación). Se muestra una sola vez; el usuario debe cambiarla al
   * entrar y todas sus sesiones se cierran.
   */
  @Post(':id/reset-password')
  @HttpCode(200)
  @RequirePlatformPermission(PLATFORM_PERMISSIONS.USERS_MANAGE)
  resetPassword(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ temporaryPassword: string }> {
    return this.auth.resetPassword(id, { userId: user.id });
  }
}
