import { AppError } from '../common/errors/app-error';
import { PasswordService } from './password.service';

describe('PasswordService', () => {
  const passwords = new PasswordService();

  it('hashes with scrypt and a random salt', async () => {
    const first = await passwords.hash('Demo1234');
    const second = await passwords.hash('Demo1234');
    expect(first).toMatch(/^scrypt\$N=16384,r=8,p=1\$[^$]+\$[^$]+$/);
    expect(first).not.toBe(second);
  });

  it('verifies the right password only', async () => {
    const stored = await passwords.hash('Demo1234');
    await expect(passwords.verify('Demo1234', stored)).resolves.toBe(true);
    await expect(passwords.verify('demo1234', stored)).resolves.toBe(false);
    await expect(passwords.verify('Demo1234', 'bcrypt$x')).resolves.toBe(false);
  });

  it('enforces length and letters plus numbers', () => {
    const codeOf = (plain: string) => {
      try {
        passwords.assertPolicy(plain);
        return null;
      } catch (error) {
        return (error as AppError).code;
      }
    };
    expect(codeOf('Ab12345')).toBe('passwordTooShort');
    expect(codeOf('abcdefgh')).toBe('weakPassword');
    expect(codeOf('12345678')).toBe('weakPassword');
    expect(codeOf('x1'.repeat(65))).toBe('weakPassword');
    expect(codeOf('Ñandú2024')).toBeNull();
  });

  it('creates temporary passwords that pass the policy', () => {
    for (let i = 0; i < 50; i++) {
      const temporary = passwords.temporary();
      expect(temporary).toHaveLength(10);
      expect(temporary).not.toMatch(/[0O1lI]/);
      expect(() => passwords.assertPolicy(temporary)).not.toThrow();
    }
  });
});
