import { panelSessionHandlers } from '@/panel/shared/session-server';

/** New access token, rotating the refresh cookie. */
export function POST(request: Request) {
  return panelSessionHandlers().renew(request);
}
