export const FIREBASE_TOKEN_VERIFIER = Symbol('FIREBASE_TOKEN_VERIFIER');

/** Datos útiles de un ID token de Firebase ya verificado. */
export interface VerifiedFirebaseToken {
  uid: string;
  /** E.164, presente si entró por SMS. */
  phoneNumber?: string;
  email?: string;
  emailVerified: boolean;
  name?: string;
  /** `phone`, `google.com`, `password`… */
  signInProvider: string;
}

/**
 * Verifica ID tokens de Firebase. Implementación real con firebase-admin;
 * las pruebas la reemplazan por una falsa.
 */
export interface FirebaseTokenVerifier {
  verify(idToken: string): Promise<VerifiedFirebaseToken>;
}
