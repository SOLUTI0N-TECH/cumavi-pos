import { sessionHandlers } from '@/shared/session-server';

/** New password (`PUT /v1/me/password`): the backend closes every session and returns a new one. */
export function POST(request: Request) {
  return sessionHandlers().changePassword(request);
}
