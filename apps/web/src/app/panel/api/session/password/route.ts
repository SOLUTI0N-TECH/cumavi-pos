import { panelSessionHandlers } from '@/panel/shared/session-server';

/** Change the password: new access token and a new refresh cookie (the backend closes the other sessions). */
export function POST(request: Request) {
  return panelSessionHandlers().changePassword(request);
}
