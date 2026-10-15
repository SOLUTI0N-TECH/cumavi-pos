import type { FirebaseWebConfig } from '@/panel/shared/config';

// Firebase is loaded only when someone signs in, so it never weighs on other
// pages. It only proves who the person is; the backend then issues its own
// tokens (docs/arquitectura-backend.md §3).

async function firebaseAuth(config: FirebaseWebConfig) {
  const [{ getApps, initializeApp }, auth] = await Promise.all([
    import('firebase/app'),
    import('firebase/auth'),
  ]);
  const app = getApps()[0] ?? initializeApp(config);
  const instance = auth.getAuth(app);
  instance.languageCode = 'es';
  return { auth, instance };
}

/** Google popup → Firebase ID token. */
export async function idTokenFromGoogle(config: FirebaseWebConfig): Promise<string> {
  const { auth, instance } = await firebaseAuth(config);
  const result = await auth.signInWithPopup(instance, new auth.GoogleAuthProvider());
  return result.user.getIdToken();
}

/**
 * Sends the SMS code (with an invisible reCAPTCHA in `recaptchaContainer`)
 * and returns the function that checks the code and gives the ID token.
 */
export async function sendSmsCode(
  config: FirebaseWebConfig,
  phoneE164: string,
  recaptchaContainer: HTMLElement,
): Promise<(code: string) => Promise<string>> {
  const { auth, instance } = await firebaseAuth(config);
  const verifier = new auth.RecaptchaVerifier(instance, recaptchaContainer, { size: 'invisible' });
  try {
    const confirmation = await auth.signInWithPhoneNumber(instance, phoneE164, verifier);
    return async (code: string) => (await confirmation.confirm(code)).user.getIdToken();
  } catch (error) {
    verifier.clear();
    throw error;
  }
}

/** Firebase error code → backend-style code, so both show the same texts. */
export function firebaseErrorCode(error: unknown): string | null {
  const code = (error as { code?: unknown })?.code;
  if (typeof code !== 'string' || !code.startsWith('auth/')) return null;
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'cancelled';
    case 'auth/invalid-phone-number':
      return 'invalidMobileNumber';
    case 'auth/invalid-verification-code':
    case 'auth/code-expired':
      return 'verificationCodeInvalid';
    case 'auth/too-many-requests':
      return 'tooManyRequests';
    case 'auth/network-request-failed':
      return 'networkError';
    default:
      return 'unknown';
  }
}
