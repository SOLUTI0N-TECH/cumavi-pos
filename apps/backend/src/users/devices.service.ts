import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DevicePlatform, UserDevice } from './entities/user-device.entity';

export interface DeviceInput {
  installationId: string;
  platform: DevicePlatform;
  appVersion?: string;
  fcmToken?: string | null;
}

@Injectable()
export class DevicesService {
  constructor(
    @InjectRepository(UserDevice)
    private readonly devices: Repository<UserDevice>,
  ) {}

  /** Registra o actualiza la instalación y la deja activa. */
  async upsert(userId: string, input: DeviceInput): Promise<UserDevice> {
    await this.devices.upsert(
      {
        user_id: userId,
        installation_id: input.installationId,
        platform: input.platform,
        app_version: input.appVersion ?? null,
        ...(input.fcmToken !== undefined && { fcm_token: input.fcmToken }),
        last_seen_at: new Date(),
        is_active: true,
      },
      ['user_id', 'installation_id'],
    );
    return this.devices.findOneOrFail({
      where: { user_id: userId, installation_id: input.installationId },
    });
  }

  /** Al cerrar sesión: deja de recibir push. */
  async deactivate(deviceId: string): Promise<void> {
    await this.devices.update(deviceId, { is_active: false, fcm_token: null });
  }
}
