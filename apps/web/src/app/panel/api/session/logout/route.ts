import { panelSessionHandlers } from '@/panel/shared/session-server';

/** Signs out in the backend and clears the session cookies. */
export function POST(request: Request) {
  return panelSessionHandlers().signOut(request);
}
