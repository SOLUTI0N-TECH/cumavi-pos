/** The backend's password rules (`PasswordService.assertPolicy`). */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export type PasswordProblem = 'passwordTooShort' | 'weakPassword';

/** What is wrong with a new password, with the backend's error codes. */
export function passwordProblem(password: string): PasswordProblem | null {
  if (password.length < PASSWORD_MIN_LENGTH) return 'passwordTooShort';
  if (password.length > PASSWORD_MAX_LENGTH || !/\p{L}/u.test(password) || !/\d/.test(password)) return 'weakPassword';
  return null;
}

export interface PasswordChange {
  currentPassword: string;
  newPassword: string;
  confirmation: string;
}

export type PasswordChangeProblem = PasswordProblem | 'currentPasswordRequired' | 'passwordsDoNotMatch' | 'samePassword';

/** The first problem of the change form, field by field. */
export function passwordChangeProblem({ currentPassword, newPassword, confirmation }: PasswordChange): PasswordChangeProblem | null {
  if (!currentPassword) return 'currentPasswordRequired';
  const problem = passwordProblem(newPassword);
  if (problem) return problem;
  if (newPassword === currentPassword) return 'samePassword';
  if (newPassword !== confirmation) return 'passwordsDoNotMatch';
  return null;
}
