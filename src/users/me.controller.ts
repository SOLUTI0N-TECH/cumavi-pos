import { Body, Controller, Get, Param, Patch, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/tenancy/tenancy.decorators';
import type { AuthUser } from '../common/tenancy/tenant-context';
import { DevicesService } from './devices.service';
import { UpdateDeviceDto } from './dtos/device.dto';
import { UpdateMeDto } from './dtos/update-me.dto';
import { UserDto, UsersService } from './users.service';

@ApiTags('me')
@ApiBearerAuth()
@Controller('me')
export class MeController {
  constructor(
    private readonly users: UsersService,
    private readonly devices: DevicesService,
  ) {}

  @Get()
  async me(@CurrentUser() user: AuthUser): Promise<UserDto> {
    return this.users.toDto(await this.users.findById(user.id));
  }

  @Patch()
  async update(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateMeDto,
  ): Promise<UserDto> {
    return this.users.toDto(await this.users.updateProfile(user.id, dto));
  }

  /** Token FCM de esta instalación (al iniciar la app o cuando cambia). */
  @Put('devices/:installationId')
  async device(
    @CurrentUser() user: AuthUser,
    @Param('installationId') installationId: string,
    @Body() dto: UpdateDeviceDto,
  ) {
    const device = await this.devices.upsert(user.id, {
      installationId,
      ...dto,
    });
    return { id: device.id, installationId: device.installation_id };
  }
}
