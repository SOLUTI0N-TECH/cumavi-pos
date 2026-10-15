import { sessionHandlers } from '@/shared/session-server';

/** Sign in: Firebase ID token or development phone → access token + HttpOnly refresh cookie. */
export function POST(request: Request) {
  return sessionHandlers().signIn(request);
}
