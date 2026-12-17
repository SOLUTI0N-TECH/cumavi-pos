import { describe, expect, it } from 'vitest';

import { passwordChangeProblem, passwordProblem } from './password';

describe('password rules', () => {
  it('asks for 8 characters with letters and numbers, like the backend', () => {
    expect(passwordProblem('abc123')).toBe('passwordTooShort');
    expect(passwordProblem('abcdefgh')).toBe('weakPassword');
    expect(passwordProblem('12345678')).toBe('weakPassword');
    expect(passwordProblem('Illimani2026')).toBeNull();
    expect(passwordProblem('ñandú2026')).toBeNull();
  });

  it('checks the change form', () => {
    const change = { currentPassword: 'Temp4567ab', newPassword: 'Illimani2026', confirmation: 'Illimani2026' };
    expect(passwordChangeProblem(change)).toBeNull();
    expect(passwordChangeProblem({ ...change, currentPassword: '' })).toBe('currentPasswordRequired');
    expect(passwordChangeProblem({ ...change, confirmation: 'Illimani2025' })).toBe('passwordsDoNotMatch');
    expect(passwordChangeProblem({ ...change, newPassword: 'Temp4567ab', confirmation: 'Temp4567ab' })).toBe('samePassword');
  });
});
