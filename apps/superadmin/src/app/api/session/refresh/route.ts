import { sessionHandlers } from '@/shared/session-server';

/** New access token, rotating the refresh cookie. */
export function POST(request: Request) {
  return sessionHandlers().renew(request);
}
