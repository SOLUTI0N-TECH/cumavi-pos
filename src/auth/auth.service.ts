import { Inject, Injectable } from '@nestjs/common';
import {
  notFound,
  unauthorized,
  unprocessable,
} from '../common/errors/app-error';
import { toBolivianE164 } from '../common/text/text';
import type { AuthUser } from '../common/tenancy/tenant-context';
import { envs } from '../config/envs.config';
import { FIREBASE_TOKEN_VERIFIER } from '../firebase/firebase-token.verifier';
import type { FirebaseTokenVerifier } from '../firebase/firebase-token.verifier';
import {
  MembershipsService,
  MembershipSummaryDto,
} from '../team/memberships.service';
import { DevicesService } from '../users/devices.service';
import { DeviceDto } from '../users/dtos/device.dto';
import { User } from '../users/entities/user.entity';
import { UserDto, UsersService } from '../users/users.service';
import { DevLoginDto, FirebaseLoginDto } from './dtos/auth.dtos';
import { ClientMeta, IssuedTokens, TokenService } from './token.service';

export interface SessionDto extends Omit<IssuedTokens, 'sessionId'> {
  user: UserDto;
  memberships: MembershipSummaryDto[];
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(FIREBASE_TOKEN_VERIFIER)
    private readonly firebase: FirebaseTokenVerifier,
    private readonly users: UsersService,
    private readonly devices: DevicesService,
    private readonly memberships: MembershipsService,
    private readonly tokens: TokenService,
  ) {}

  /** `POST /auth/firebase`: ID token de Firebase → sesión propia. */
  async loginWithFirebase(
    dto: FirebaseLoginDto,
    meta: ClientMeta,
  ): Promise<SessionDto> {
    const verified = await this.firebase.verify(dto.idToken);
    const user = await this.users.resolveFirebaseUser(verified);
    return this.startSession(user, dto.device, meta);
  }

  /**
   * `POST /auth/dev`: entra por celular sin Firebase. Solo desarrollo y
   * pruebas (`DEV_AUTH_ENABLED`); en producción responde 404.
   */
  async loginDev(dto: DevLoginDto, meta: ClientMeta): Promise<SessionDto> {
    if (!envs.devAuthEnabled) {
      throw notFound('notFound', 'Not found');
    }
    const phone = toBolivianE164(dto.phone);
    if (!phone) {
      throw unprocessable(
        'invalidMobileNumber',
        'Invalid Bolivian mobile number',
      );
    }
    const user = await this.users.findOrCreateByPhone(phone, dto.displayName);
    if (!user.is_active) {
      throw unauthorized('userInactive', 'User is not active');
    }
    return this.startSession(user, dto.device, meta);
  }

  async refresh(refreshToken: string, meta: ClientMeta): Promise<SessionDto> {
    const rotated = await this.tokens.rotate(refreshToken, meta);
    if (!(await this.users.isActive(rotated.userId))) {
      await this.tokens.revokeFamily(rotated.sessionId, 'user_inactive');
      throw unauthorized('userInactive', 'User is not active');
    }
    const user = await this.users.findById(rotated.userId);
    return this.toSession(rotated, user);
  }

  async signOut(authUser: AuthUser): Promise<void> {
    const deviceId = await this.tokens.deviceOfFamily(authUser.sessionId);
    await this.tokens.revokeFamily(authUser.sessionId, 'sign_out');
    if (deviceId) {
      await this.devices.deactivate(deviceId);
    }
  }

  private async startSession(
    user: User,
    device: DeviceDto | undefined,
    meta: ClientMeta,
  ): Promise<SessionDto> {
    const registered = device
      ? await this.devices.upsert(user.id, device)
      : null;
    const tokens = await this.tokens.issue(user.id, {
      ...meta,
      deviceId: registered?.id ?? null,
    });
    return this.toSession(tokens, user);
  }

  private async toSession(
    tokens: IssuedTokens,
    user: User,
  ): Promise<SessionDto> {
    return {
      accessToken: tokens.accessToken,
      accessTokenExpiresIn: tokens.accessTokenExpiresIn,
      refreshToken: tokens.refreshToken,
      refreshTokenExpiresAt: tokens.refreshTokenExpiresAt,
      user: await this.users.toDto(user),
      memberships: await this.memberships.listForUser(user.id),
    };
  }
}
