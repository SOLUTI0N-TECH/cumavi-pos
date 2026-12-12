import { Global, Logger, Module } from '@nestjs/common';
import {
  type ServiceAccount,
  cert,
  getApps,
  initializeApp,
  applicationDefault,
} from 'firebase-admin/app';
import * as fs from 'fs';
import * as path from 'path';
import { envs } from '../config/envs.config';
import { FIREBASE_APP } from './firebase.module.tokens';

function createFirebaseApp() {
  const logger = new Logger('Firebase');
  if (envs.isTest) return null;

  const existing = getApps()[0];
  if (existing) return existing;

  try {
    if (envs.FIREBASE_CREDENTIALS_PATH) {
      const file = path.resolve(process.cwd(), envs.FIREBASE_CREDENTIALS_PATH);
      const serviceAccount = JSON.parse(
        fs.readFileSync(file, 'utf8'),
      ) as ServiceAccount & { project_id?: string };
      return initializeApp({
        credential: cert(serviceAccount),
        projectId: envs.FIREBASE_PROJECT_ID || serviceAccount.project_id,
      });
    }
    if (envs.FIREBASE_PROJECT_ID) {
      return initializeApp({
        credential: applicationDefault(),
        projectId: envs.FIREBASE_PROJECT_ID,
      });
    }
  } catch (error) {
    logger.warn(`Firebase not initialized: ${(error as Error).message}`);
    return null;
  }

  logger.warn('Firebase credentials not set: push notifications disabled');
  return null;
}

/**
 * firebase-admin, solo para notificaciones push (FCM, B7). El login no usa
 * Firebase: es correo y contraseña propios (`src/auth`).
 */
@Global()
@Module({
  providers: [{ provide: FIREBASE_APP, useFactory: createFirebaseApp }],
  exports: [FIREBASE_APP],
})
export class FirebaseModule {}
