import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  BusinessScoped,
  Ctx,
  RequirePermission,
} from '../common/tenancy/tenancy.decorators';
import type { TenantContext } from '../common/tenancy/tenant-context';
import { CreateMemberDto, UpdateMemberDto } from './dtos/member.dtos';
import { MemberDto, MembersService } from './members.service';

/** Equipo del negocio (docs/modulos/usuarios.md §7). */
@ApiTags('team')
@Controller('members')
@BusinessScoped()
export class MembersController {
  constructor(private readonly members: MembersService) {}

  @Get()
  @RequirePermission('member.view')
  list(@Ctx() ctx: TenantContext): Promise<MemberDto[]> {
    return this.members.list(ctx);
  }

  /** La contraseña temporal solo se devuelve aquí, una vez. */
  @Post()
  @RequirePermission('member.invite')
  create(@Ctx() ctx: TenantContext, @Body() dto: CreateMemberDto) {
    return this.members.create(ctx, dto);
  }

  @Get(':id')
  @RequirePermission('member.view')
  get(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<MemberDto> {
    return this.members.get(ctx, id);
  }

  @Patch(':id')
  @RequirePermission('member.update')
  update(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMemberDto,
  ): Promise<MemberDto> {
    return this.members.update(ctx, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('member.remove')
  remove(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.members.remove(ctx, id);
  }

  @Post(':id/reset-password')
  @HttpCode(200)
  @RequirePermission('member.update')
  resetPassword(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ temporaryPassword: string }> {
    return this.members.resetPassword(ctx, id);
  }
}
