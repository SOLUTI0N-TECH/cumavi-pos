import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const handlers = new Map<string, (...args: unknown[]) => void>();
const socket = {
  on: vi.fn((event: string, handler: (...args: unknown[]) => void) => handlers.set(event, handler)),
  emit: vi.fn(),
  connect: vi.fn(),
  disconnect: vi.fn(),
  removeAllListeners: vi.fn(),
};
const io = vi.fn((url: string, options: unknown) => (void url, void options, socket));
vi.mock('socket.io-client', () => ({ io: (url: string, options: unknown) => io(url, options) }));

const { connectRealtime } = await import('./realtime');

describe('connectRealtime', () => {
  beforeEach(() => {
    handlers.clear();
    vi.clearAllMocks();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  function connect(onEvent = vi.fn(), onStatus = vi.fn()) {
    const disconnect = connectRealtime({
      apiUrl: 'http://localhost:3000/v1',
      getToken: () => 'access-1',
      businessId: 'b1',
      branchId: 'c1',
      events: ['order.created'],
      onEvent,
      onStatus,
    });
    return { disconnect, onEvent, onStatus };
  }

  it('joins the business and branch on every connection and forwards events', () => {
    const { onEvent, onStatus } = connect();
    expect(io.mock.calls[0]![0]).toBe('http://localhost:3000/realtime');
    const auth = (io.mock.calls[0]![1] as { auth: (send: (data: unknown) => void) => void }).auth;
    const send = vi.fn();
    auth(send);
    expect(send).toHaveBeenCalledWith({ token: 'access-1' });

    handlers.get('connect')!();
    expect(socket.emit).toHaveBeenCalledWith('subscribe', { businessId: 'b1', branchId: 'c1' });
    expect(onStatus).toHaveBeenLastCalledWith(true);

    handlers.get('order.created')!({ id: 'o1' });
    expect(onEvent).toHaveBeenCalledWith('order.created', { id: 'o1' });
  });

  it('reconnects a while after the server closes the socket, and stops on disconnect', () => {
    const { disconnect, onStatus } = connect();
    handlers.get('disconnect')!('io server disconnect');
    expect(onStatus).toHaveBeenLastCalledWith(false);
    vi.advanceTimersByTime(5_000);
    expect(socket.connect).toHaveBeenCalledTimes(1);

    disconnect();
    expect(socket.removeAllListeners).toHaveBeenCalled();
    expect(socket.disconnect).toHaveBeenCalled();
  });
});
