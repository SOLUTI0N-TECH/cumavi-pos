import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { notFound, unprocessable } from '../common/errors/app-error';
import {
  cleanText,
  nationalNumber,
  normalizeEmail,
  toBolivianE164,
} from '../common/text/text';
import { FilesService } from '../files/files.service';
import { User } from './entities/user.entity';

export interface UserDto {
  id: string;
  displayName: string;
  /** Número nacional (8 dígitos) si es boliviano; si no, E.164. */
  phone: string | null;
  email: string;
  avatarUrl: string | null;
  /** Tiene una contraseña temporal: la app pide cambiarla antes de seguir. */
  mustChangePassword: boolean;
  createdAt: string;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly files: FilesService,
  ) {}

  async findById(id: string): Promise<User> {
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw notFound('notFound', 'User not found');
    return user;
  }

  /** Existe, no está borrado y está activo. */
  async isActive(id: string): Promise<boolean> {
    return !!(await this.authState(id))?.is_active;
  }

  /** Para el guard de JWT: estado y último cambio de contraseña. */
  authState(
    id: string,
  ): Promise<Pick<User, 'id' | 'is_active' | 'password_changed_at'> | null> {
    return this.users.findOne({
      where: { id },
      select: { id: true, is_active: true, password_changed_at: true },
    });
  }

  /** Para el login: incluye `password_hash` (oculto por defecto). */
  findByEmailWithPassword(email: string): Promise<User | null> {
    return this.users
      .createQueryBuilder('user')
      .addSelect('user.password_hash')
      .where('user.email = :email', { email: normalizeEmail(email) })
      .getOne();
  }

  async findPasswordHash(id: string): Promise<string> {
    const user = await this.users
      .createQueryBuilder('user')
      .select(['user.id', 'user.password_hash'])
      .where('user.id = :id', { id })
      .getOne();
    if (!user) throw notFound('notFound', 'User not found');
    return user.password_hash;
  }

  /**
   * Crea una cuenta con contraseña ya hasheada. Valida nombre (al menos dos
   * palabras) y celular opcional. Un correo repetido responde `emailTaken`
   * por la constraint `UQ_users_email`.
   */
  async createWithPassword(input: {
    displayName: string;
    email: string;
    passwordHash: string;
    phone?: string | null;
    mustChangePassword?: boolean;
  }): Promise<User> {
    const displayName = cleanText(input.displayName);
    if (displayName.split(' ').filter(Boolean).length < 2) {
      throw unprocessable('fullNameRequired', 'Full name is required');
    }
    let phone: string | null = null;
    if (input.phone) {
      phone = toBolivianE164(input.phone);
      if (!phone) {
        throw unprocessable(
          'invalidMobileNumber',
          'Invalid Bolivian mobile number',
        );
      }
    }
    const created = await this.users.save(
      this.users.create({
        display_name: displayName.slice(0, 120),
        email: normalizeEmail(input.email),
        password_hash: input.passwordHash,
        must_change_password: input.mustChangePassword ?? false,
        phone_e164: phone,
      }),
    );
    return this.findById(created.id);
  }

  /** Cambia la contraseña y desbloquea la cuenta. */
  async setPassword(
    userId: string,
    passwordHash: string,
    options: { temporary: boolean },
  ): Promise<void> {
    await this.users.update(userId, {
      password_hash: passwordHash,
      must_change_password: options.temporary,
      password_changed_at: new Date(),
      failed_login_attempts: 0,
      locked_until: null,
    });
  }

  /**
   * Suma un intento fallido (atómico) y bloquea la cuenta al llegar al
   * máximo. Devuelve el bloqueo vigente, si hay.
   */
  async registerFailedLogin(
    userId: string,
    maxAttempts: number,
    lockMinutes: number,
  ): Promise<Date | null> {
    const rows: [Array<{ locked_until: Date | null }>, number] =
      await this.users.query(
        `UPDATE users
         SET failed_login_attempts = CASE
               WHEN failed_login_attempts + 1 >= $2 THEN 0
               ELSE failed_login_attempts + 1 END,
             locked_until = CASE
               WHEN failed_login_attempts + 1 >= $2
               THEN now() + make_interval(mins => $3)
               ELSE locked_until END
         WHERE id = $1
         RETURNING locked_until`,
        [userId, maxAttempts, lockMinutes],
      );
    const lockedUntil = rows[0]?.[0]?.locked_until ?? null;
    return lockedUntil && lockedUntil > new Date() ? lockedUntil : null;
  }

  async registerSuccessfulLogin(userId: string): Promise<void> {
    await this.users.update(userId, {
      failed_login_attempts: 0,
      locked_until: null,
      last_login_at: new Date(),
    });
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
      mustChangePassword: user.must_change_password,
      createdAt: user.created_at.toISOString(),
    };
  }
}
