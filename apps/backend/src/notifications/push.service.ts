import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { App } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import { In, Repository } from 'typeorm';
import { FIREBASE_APP } from '../firebase/firebase.module.tokens';
import { UserDevice } from '../users/entities/user-device.entity';

export interface PushMessage {
  title: string;
  body: string;
  /** Valores string (requisito de FCM). */
  data: Record<string, string>;
}

const STALE_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

/**
 * Push con FCM (único uso de Firebase). Sin credenciales no envía nada; los
 * tokens que FCM rechaza se borran.
 */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);

  constructor(
    @Inject(FIREBASE_APP) private readonly app: App | null,
    @InjectRepository(UserDevice)
    private readonly devices: Repository<UserDevice>,
  ) {}

  async sendToUsers(userIds: string[], message: PushMessage): Promise<void> {
    if (!this.app || !userIds.length) return;
    const devices = await this.devices.find({
      where: { user_id: In(userIds), is_active: true },
      select: { id: true, fcm_token: true },
    });
    const tokens = devices
      .map((d) => d.fcm_token)
      .filter((t): t is string => !!t);
    if (!tokens.length) return;
    try {
      const result = await getMessaging(this.app).sendEachForMulticast({
        tokens,
        notification: { title: message.title, body: message.body },
        data: message.data,
        android: { priority: 'high' },
      });
      const stale = result.responses
        .map((r, i) =>
          !r.success && STALE_TOKEN_CODES.has(r.error?.code ?? '')
            ? tokens[i]
            : null,
        )
        .filter((t): t is string => !!t);
      if (stale.length) {
        await this.devices.update(
          { fcm_token: In(stale) },
          { fcm_token: null },
        );
      }
    } catch (error) {
      this.logger.warn(`Push failed: ${(error as Error).message}`);
    }
  }
}
