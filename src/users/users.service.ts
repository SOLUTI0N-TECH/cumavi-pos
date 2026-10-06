import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { Transactional } from 'typeorm-transactional';
import { notFound, unauthorized } from '../common/errors/app-error';
import { cleanText, nationalNumber } from '../common/text/text';
import type { VerifiedFirebaseToken } from '../firebase/firebase-token.verifier';
import { FilesService } from '../files/files.service';
import { AuthIdentity } from './entities/auth-identity.entity';
import { User } from './entities/user.entity';

export interface UserDto {
  id: string;
  displayName: string;
  /** Número nacional (8 dígitos) si es boliviano; si no, E.164. */
  phone: string | null;
  email: string | null;
  avatarUrl: string | null;
  createdAt: string;
}

const FIREBASE_PROVIDER = 'firebase';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(AuthIdentity)
    private readonly identities: Repository<AuthIdentity>,
    private readonly files: FilesService,
  ) {}

  async findById(id: string): Promise<User> {
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw notFound('notFound', 'User not found');
    return user;
  }

  /** Para el guard de JWT: existe, no está borrado y está activo. */
  async isActive(id: string): Promise<boolean> {
    const user = await this.users.findOne({
      where: { id },
      select: { id: true, is_active: true },
    });
    return !!user?.is_active;
  }

  findByPhone(phoneE164: string): Promise<User | null> {
    return this.users.findOne({ where: { phone_e164: phoneE164 } });
  }

  /**
   * Usuario de un ID token de Firebase. Si el uid es nuevo, se vincula a un
   * usuario existente con el mismo celular o email verificado (AUT-R1), así
   * entrar con SMS y luego con Google no crea dos cuentas.
   */
  async resolveFirebaseUser(token: VerifiedFirebaseToken): Promise<User> {
    try {
      return await this.resolveOrCreate(token);
    } catch (error) {
      // Dos primeros logins simultáneos del mismo uid: el segundo encuentra
      // el usuario que creó el primero.
      if (error instanceof QueryFailedError) {
        return this.resolveOrCreate(token);
      }
      throw error;
    }
  }

  @Transactional()
  private async resolveOrCreate(token: VerifiedFirebaseToken): Promise<User> {
    const identity = await this.identities.findOne({
      where: { provider: FIREBASE_PROVIDER, subject: token.uid },
      relations: { user: true },
    });

    let user = identity?.user ?? null;
    if (!user) {
      user = await this.findLinkableUser(token);
    }
    if (!user) {
      user = await this.users.save(
        this.users.create({
          display_name: cleanText(
            token.name || token.phoneNumber || token.email || 'Usuario',
          ).slice(0, 120),
          phone_e164: token.phoneNumber ?? null,
          email: token.emailVerified ? (token.email ?? null) : null,
        }),
      );
    }
    if (!user.is_active) {
      throw unauthorized('userInactive', 'User is not active');
    }

    // Completa datos que el usuario no tenía (nunca pisa los existentes).
    const patch: Partial<User> = { last_login_at: new Date() };
    if (!user.phone_e164 && token.phoneNumber) {
      patch.phone_e164 = token.phoneNumber;
    }
    if (!user.email && token.email && token.emailVerified) {
      patch.email = token.email;
    }
    await this.users.update(user.id, patch);

    const methods = new Set([
      ...(identity?.sign_in_methods ?? []),
      token.signInProvider,
    ]);
    await this.identities.upsert(
      {
        user_id: user.id,
        provider: FIREBASE_PROVIDER,
        subject: token.uid,
        sign_in_methods: [...methods],
        phone: token.phoneNumber ?? null,
        email: token.email ?? null,
        last_used_at: new Date(),
      },
      ['provider', 'subject'],
    );

    return { ...user, ...patch };
  }

  private async findLinkableUser(
    token: VerifiedFirebaseToken,
  ): Promise<User | null> {
    if (token.phoneNumber) {
      const byPhone = await this.findByPhone(token.phoneNumber);
      if (byPhone) return byPhone;
    }
    if (token.email && token.emailVerified) {
      return this.users.findOne({ where: { email: token.email } });
    }
    return null;
  }

  /** Login de desarrollo y seeders: usuario por celular, creado si falta. */
  async findOrCreateByPhone(
    phoneE164: string,
    displayName?: string,
  ): Promise<User> {
    const existing = await this.findByPhone(phoneE164);
    if (existing) {
      await this.users.update(existing.id, { last_login_at: new Date() });
      return existing;
    }
    return this.users.save(
      this.users.create({
        display_name: cleanText(displayName || phoneE164).slice(0, 120),
        phone_e164: phoneE164,
        last_login_at: new Date(),
      }),
    );
  }

  async updateProfile(
    userId: string,
    input: { displayName?: string; avatarFileId?: string | null },
  ): Promise<User> {
    const patch: Partial<User> = {};
    if (input.displayName !== undefined) {
      patch.display_name = cleanText(input.displayName);
    }
    if (input.avatarFileId !== undefined) {
      if (input.avatarFileId) {
        await this.files.findAttachable(input.avatarFileId, { userId });
      }
      patch.avatar_file_id = input.avatarFileId;
    }
    if (Object.keys(patch).length) {
      await this.users.update(userId, patch);
    }
    return this.findById(userId);
  }

  async toDto(user: User): Promise<UserDto> {
    const urls = await this.files.urlsByIds([user.avatar_file_id]);
    return {
      id: user.id,
      displayName: user.display_name,
      phone: user.phone_e164 ? nationalNumber(user.phone_e164) : null,
      email: user.email,
      avatarUrl: user.avatar_file_id
        ? (urls.get(user.avatar_file_id) ?? null)
        : null,
      createdAt: user.created_at.toISOString(),
    };
  }
}
