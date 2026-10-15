import type { FirebaseWebConfig } from '@/shared/config';

/**
 * Google popup → Firebase ID token. The team signs in with Google only
 * (ADM-R3); Firebase loads only when someone signs in.
 */
export async function idTokenFromGoogle(config: FirebaseWebConfig): Promise<string> {
  const [{ getApps, initializeApp }, auth] = await Promise.all([
    import('firebase/app'),
    import('firebase/auth'),
  ]);
  const app = getApps()[0] ?? initializeApp(config);
  const instance = auth.getAuth(app);
  instance.languageCode = 'es';
  const result = await auth.signInWithPopup(instance, new auth.GoogleAuthProvider());
  return result.user.getIdToken();
}

/** Closing the popup is not an error worth showing. */
export function isCancelledPopup(error: unknown): boolean {
  const code = (error as { code?: unknown })?.code;
  return code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request';
}
