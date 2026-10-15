import { uuidv7 } from '@cumavi-pos/api-client';

import { panelConfig, usesMockData } from '@/panel/shared/config';
import type { AuthRepository } from '../domain/auth-repository';
import { HttpAuthRepository } from './http-auth-repository';
import { MockAuthRepository } from './mock-auth-repository';

let instance: AuthRepository | undefined;

/** The only place that decides between demo data and the API for the session. */
export function authRepository(): AuthRepository {
  instance ??= usesMockData('session')
    ? new MockAuthRepository()
    : new HttpAuthRepository(panelConfig.apiUrl, installationId);
  return instance;
}

const INSTALLATION_KEY = 'cumavi.panel.installation-id';

/** Stable id of this browser, sent as the device on sign-in (`user_devices`). */
function installationId(): string {
  try {
    const saved = window.localStorage.getItem(INSTALLATION_KEY);
    if (saved) return saved;
    const created = uuidv7();
    window.localStorage.setItem(INSTALLATION_KEY, created);
    return created;
  } catch {
    return uuidv7();
  }
}
