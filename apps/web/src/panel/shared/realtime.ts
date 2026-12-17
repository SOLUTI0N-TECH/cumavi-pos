import { io, type Socket } from 'socket.io-client';

export interface RealtimeOptions {
  /** Backend URL with `/v1`; the socket lives at `<origin>/realtime`. */
  apiUrl: string;
  /** Current access token, read again on every (re)connection. */
  getToken: () => string | null;
  businessId: string;
  branchId: string | null;
  /** Events to listen to, e.g. `order.created`. */
  events: readonly string[];
  onEvent: (event: string, payload: unknown) => void;
  onStatus?: (connected: boolean) => void;
}

/** Wait before reconnecting after the server closed the socket (e.g. an expired token). */
const RETRY_AFTER_SERVER_CLOSE_MS = 5_000;

/**
 * Socket.IO of the backend (`/realtime`): connects with the access token,
 * joins the active business and branch with `subscribe` (again after every
 * reconnection) and forwards the given events. Returns the disconnect function.
 */
export function connectRealtime(options: RealtimeOptions): () => void {
  const origin = new URL(options.apiUrl).origin;
  const socket: Socket = io(`${origin}/realtime`, {
    transports: ['websocket'],
    auth: (send) => send({ token: options.getToken() ?? '' }),
  });
  let retry: ReturnType<typeof setTimeout> | undefined;

  socket.on('connect', () => {
    socket.emit('subscribe', { businessId: options.businessId, branchId: options.branchId ?? undefined });
    options.onStatus?.(true);
  });
  socket.on('disconnect', (reason) => {
    options.onStatus?.(false);
    // Socket.IO reconnects by itself unless the server closed the socket.
    if (reason === 'io server disconnect') {
      retry = setTimeout(() => socket.connect(), RETRY_AFTER_SERVER_CLOSE_MS);
    }
  });
  for (const event of options.events) {
    socket.on(event, (payload: unknown) => options.onEvent(event, payload));
  }

  return () => {
    clearTimeout(retry);
    socket.removeAllListeners();
    socket.disconnect();
  };
}
