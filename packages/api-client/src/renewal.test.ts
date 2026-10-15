import { describe, expect, it, vi } from 'vitest';

import { createRenewalCoordinator } from './renewal';

/** In-memory stand-ins for Web Locks and BroadcastChannel shared by "tabs". */
function fakeBrowser() {
  let queue = Promise.resolve();
  const locks = {
    request: ((_name: string, callback: () => Promise<unknown>) => {
      const result = queue.then(callback);
      queue = result.then(
        () => undefined,
        () => undefined,
      );
      return result;
    }) as unknown as LockManager['request'],
  };

  const listeners = new Set<{ channel: object; handler: (event: MessageEvent) => void }>();
  const createChannel = () => {
    const channel = {
      addEventListener: (_type: string, handler: (event: MessageEvent) => void) =>
        listeners.add({ channel, handler }),
      postMessage: (data: unknown) => {
        for (const listener of listeners) {
          if (listener.channel !== channel) listener.handler({ data } as MessageEvent);
        }
      },
      close: () => {},
    };
    return channel as unknown as BroadcastChannel;
  };

  return { locks, createChannel };
}

describe('createRenewalCoordinator', () => {
  it('shares one renewal between concurrent calls in the same tab', async () => {
    const renew = vi.fn(async () => 'token');
    const coordinator = createRenewalCoordinator({ renew, name: 't', locks: null, createChannel: null });

    const results = await Promise.all([coordinator.run(), coordinator.run(), coordinator.run()]);

    expect(results).toEqual(['token', 'token', 'token']);
    expect(renew).toHaveBeenCalledTimes(1);
  });

  it('lets a waiting tab reuse the token another tab just got', async () => {
    const browser = fakeBrowser();
    let release!: () => void;
    const renewA = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          release = () => resolve('token-from-a');
        }),
    );
    const renewB = vi.fn(async () => 'token-from-b');
    const onRenewedElsewhere = vi.fn();

    const tabA = createRenewalCoordinator({ renew: renewA, name: 's', ...browser });
    const tabB = createRenewalCoordinator({ renew: renewB, name: 's', onRenewedElsewhere, ...browser });

    const resultA = tabA.run();
    await Promise.resolve();
    const resultB = tabB.run(); // waits for tab A's lock
    release();

    await expect(resultA).resolves.toBe('token-from-a');
    await expect(resultB).resolves.toBe('token-from-a');
    expect(renewB).not.toHaveBeenCalled();
    expect(onRenewedElsewhere).toHaveBeenCalledWith('token-from-a');
  });
});
