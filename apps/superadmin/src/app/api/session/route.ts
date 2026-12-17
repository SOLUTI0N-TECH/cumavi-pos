import { sessionHandlers } from '@/shared/session-server';

/** Sign in: email and password → access token + HttpOnly refresh cookie. */
export function POST(request: Request) {
  return sessionHandlers().signIn(request);
}
