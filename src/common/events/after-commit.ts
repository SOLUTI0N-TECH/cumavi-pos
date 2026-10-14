import { runOnTransactionCommit } from 'typeorm-transactional';

/**
 * Ejecuta `fn` cuando la transacción actual se confirma (eventos, sockets,
 * push: nunca avisar algo que después se revierte). Fuera de una transacción
 * se ejecuta enseguida.
 */
export function afterCommit(fn: () => void): void {
  try {
    runOnTransactionCommit(fn);
  } catch {
    setImmediate(fn);
  }
}
