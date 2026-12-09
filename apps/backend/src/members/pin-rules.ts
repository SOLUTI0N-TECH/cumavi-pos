/** Intentos fallidos seguidos antes de bloquear el PIN (USR-R6). */
export const MAX_FAILED_PINS = 5;
export const PIN_LOCK_MINUTES = 15;

/**
 * 4 a 6 dígitos que no sean triviales: todos iguales (1111) ni una escalera
 * ascendente o descendente (1234, 9876, 012345).
 */
export function isAcceptablePin(pin: string): boolean {
  if (!/^\d{4,6}$/.test(pin)) return false;
  const digits = [...pin].map(Number);
  const steps = new Set(digits.slice(1).map((d, i) => d - digits[i]));
  if (steps.size !== 1) return true;
  const [step] = steps;
  return step !== 0 && step !== 1 && step !== -1;
}
