import { sessionHandlers } from '@/shared/session-server';

/** Signs out in the backend and clears the session cookies. */
export function POST(request: Request) {
  return sessionHandlers().signOut(request);
}
