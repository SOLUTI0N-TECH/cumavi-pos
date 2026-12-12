import { Injectable } from '@nestjs/common';
import { randomBytes, randomInt, scrypt, timingSafeEqual } from 'crypto';
import { unprocessable } from '../common/errors/app-error';

const KEY_LENGTH = 64;
const SALT_LENGTH = 16;
const PARAMS = { N: 16384, r: 8, p: 1 };
const MAX_MEMORY = 64 * 1024 * 1024;

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

// Sin 0/O/1/l/I para que se pueda dictar o copiar a mano.
const TEMPORARY_ALPHABET =
  'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function derive(
  plain: string,
  salt: Buffer,
  params: { N: number; r: number; p: number },
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      plain.normalize('NFKC'),
      salt,
      KEY_LENGTH,
      { ...params, maxmem: MAX_MEMORY },
      (error, key) => (error ? reject(error) : resolve(key)),
    );
  });
}

/**
 * Contraseñas con scrypt de `node:crypto` (sin dependencias nativas).
 * Formato guardado: `scrypt$N=16384,r=8,p=1$<salt b64>$<hash b64>`; los
 * parámetros van en el string para poder subirlos sin romper los hashes viejos.
 */
@Injectable()
export class PasswordService {
  /** Hash de una contraseña que no existe, para igualar tiempos de respuesta. */
  private dummyHash: Promise<string> | null = null;

  async hash(plain: string): Promise<string> {
    const salt = randomBytes(SALT_LENGTH);
    const key = await derive(plain, salt, PARAMS);
    return [
      'scrypt',
      `N=${PARAMS.N},r=${PARAMS.r},p=${PARAMS.p}`,
      salt.toString('base64'),
      key.toString('base64'),
    ].join('$');
  }

  async verify(plain: string, stored: string): Promise<boolean> {
    const [scheme, rawParams, rawSalt, rawKey] = stored.split('$');
    if (scheme !== 'scrypt' || !rawParams || !rawSalt || !rawKey) return false;
    const params = Object.fromEntries(
      rawParams.split(',').map((pair) => {
        const [name, value] = pair.split('=');
        return [name, Number(value)];
      }),
    ) as { N: number; r: number; p: number };
    if (!params.N || !params.r || !params.p) return false;

    const expected = Buffer.from(rawKey, 'base64');
    const actual = await derive(plain, Buffer.from(rawSalt, 'base64'), params);
    return (
      actual.length === expected.length && timingSafeEqual(actual, expected)
    );
  }

  /** Gasta el mismo tiempo que un `verify` real cuando el correo no existe. */
  async verifyDummy(plain: string): Promise<void> {
    this.dummyHash ??= this.hash(randomBytes(16).toString('hex'));
    await this.verify(plain, await this.dummyHash);
  }

  /** 8–128 caracteres, con al menos una letra y un número. */
  assertPolicy(plain: string): void {
    if (plain.length < PASSWORD_MIN_LENGTH) {
      throw unprocessable(
        'passwordTooShort',
        `Password must have at least ${PASSWORD_MIN_LENGTH} characters`,
      );
    }
    if (plain.length > PASSWORD_MAX_LENGTH) {
      throw unprocessable(
        'weakPassword',
        `Password must have at most ${PASSWORD_MAX_LENGTH} characters`,
      );
    }
    if (!/\p{L}/u.test(plain) || !/\d/.test(plain)) {
      throw unprocessable(
        'weakPassword',
        'Password must contain letters and numbers',
      );
    }
  }

  /** Contraseña temporal de 10 caracteres (cumple la política). */
  temporary(): string {
    const pick = (alphabet: string) => alphabet[randomInt(alphabet.length)];
    const chars = Array.from({ length: 8 }, () => pick(TEMPORARY_ALPHABET));
    chars.push(pick('abcdefghjkmnpqrstuvwxyz'), pick('23456789'));
    // Mezcla (Fisher–Yates) para que la letra y el número no queden al final.
    for (let i = chars.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    return chars.join('');
  }
}
