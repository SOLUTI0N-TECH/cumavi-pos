import { Inject, Injectable } from '@nestjs/common';
import type { App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { serviceUnavailable, unauthorized } from '../common/errors/app-error';
import {
  FirebaseTokenVerifier,
  VerifiedFirebaseToken,
} from './firebase-token.verifier';
import { FIREBASE_APP } from './firebase.module.tokens';

@Injectable()
export class FirebaseAdminVerifier implements FirebaseTokenVerifier {
  constructor(@Inject(FIREBASE_APP) private readonly app: App | null) {}

  async verify(idToken: string): Promise<VerifiedFirebaseToken> {
    if (!this.app) {
      throw serviceUnavailable(
        'authUnavailable',
        'Firebase is not configured on this server',
      );
    }
    try {
      // checkRevoked: rechaza tokens de cuentas deshabilitadas o revocadas.
      const decoded = await getAuth(this.app).verifyIdToken(idToken, true);
      return {
        uid: decoded.uid,
        phoneNumber: decoded.phone_number,
        email: decoded.email?.toLowerCase(),
        emailVerified: decoded.email_verified === true,
        name: typeof decoded.name === 'string' ? decoded.name : undefined,
        signInProvider: decoded.firebase.sign_in_provider,
      };
    } catch {
      throw unauthorized('verificationCodeInvalid', 'Invalid Firebase token');
    }
  }
}
