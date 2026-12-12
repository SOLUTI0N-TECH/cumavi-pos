import {
  Controller,
  Get,
  HttpCode,
  Param,
  ParseBoolPipe,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiQuery, ApiTags } from '@nestjs/swagger';
import { BusinessScoped, Ctx } from '../common/tenancy/tenancy.decorators';
import type { TenantContext } from '../common/tenancy/tenant-context';
import { NotificationsService } from './notifications.service';

/** Bandeja de notificaciones del usuario en el negocio activo. */
@ApiTags('notifications')
@Controller('notifications')
@BusinessScoped()
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @ApiQuery({ name: 'unread', required: false, type: Boolean })
  @ApiQuery({ name: 'cursor', required: false })
  list(
    @Ctx() ctx: TenantContext,
    @Query('unread', new ParseBoolPipe({ optional: true })) unread?: boolean,
    @Query('cursor') cursor?: string,
  ) {
    return this.notifications.list(ctx, { unread, cursor });
  }

  /** Antes de `:id/read`. */
  @Post('read-all')
  @HttpCode(204)
  readAll(@Ctx() ctx: TenantContext): Promise<void> {
    return this.notifications.markAllRead(ctx);
  }

  @Post(':id/read')
  @HttpCode(204)
  read(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.notifications.markRead(ctx, id);
  }
}
