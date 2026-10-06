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
import { FirebaseAdminVerifier } from './firebase-admin.verifier';
import { FIREBASE_TOKEN_VERIFIER } from './firebase-token.verifier';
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

  logger.warn(
    'Firebase credentials not set: POST /v1/auth/firebase will answer 503',
  );
  return null;
}

/** firebase-admin: verificación de ID tokens (y push en B7). */
@Global()
@Module({
  providers: [
    { provide: FIREBASE_APP, useFactory: createFirebaseApp },
    { provide: FIREBASE_TOKEN_VERIFIER, useClass: FirebaseAdminVerifier },
  ],
  exports: [FIREBASE_APP, FIREBASE_TOKEN_VERIFIER],
})
export class FirebaseModule {}
