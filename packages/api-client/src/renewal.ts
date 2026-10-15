export interface RenewalCoordinatorOptions<T> {
  /** Does the actual renewal (one network call). */
  renew: () => Promise<T>;
  /** Name shared by every tab of the same app, e.g. `cumavi-panel-session`. */
  name: string;
  /** Called in this tab when another tab renewed the session first. */
  onRenewedElsewhere?: (value: T) => void;
  /** Injectable for tests; default: the browser's Web Locks and BroadcastChannel. */
  locks?: Pick<LockManager, 'request'> | null;
  createChannel?: ((name: string) => BroadcastChannel) | null;
}

export interface RenewalCoordinator<T> {
  /** Renews once even if called many times at once, in this or other tabs. */
  run(): Promise<T>;
  dispose(): void;
}

/**
 * Makes sure a single tab renews the session at a time. The backend rotates
 * refresh tokens and revokes the whole session when one is reused (AUT-R3), so
 * two tabs renewing together would sign the person out.
 *
 * - In this tab, concurrent calls share one promise.
 * - Across tabs, a Web Lock serializes renewals; the winner broadcasts the
 *   result, and a tab that was waiting for the lock reuses it instead of
 *   renewing again with a refresh token that is already spent.
 */
export function createRenewalCoordinator<T>(
  options: RenewalCoordinatorOptions<T>,
): RenewalCoordinator<T> {
  const locks =
    options.locks !== undefined
      ? options.locks
      : typeof navigator !== 'undefined' && 'locks' in navigator
        ? navigator.locks
        : null;
  const channel =
    options.createChannel !== undefined
      ? (options.createChannel?.(options.name) ?? null)
      : typeof BroadcastChannel !== 'undefined'
        ? new BroadcastChannel(options.name)
        : null;

  let inFlight: Promise<T> | null = null;
  let generation = 0;
  let latest: { generation: number; value: T } | null = null;

  channel?.addEventListener('message', (event: MessageEvent<{ value: T }>) => {
    generation += 1;
    latest = { generation, value: event.data.value };
    options.onRenewedElsewhere?.(event.data.value);
  });

  async function renewAndShare(): Promise<T> {
    const value = await options.renew();
    try {
      channel?.postMessage({ value });
    } catch {
      // Channel already closed (page leaving): other tabs will renew themselves.
    }
    return value;
  }

  function run(): Promise<T> {
    if (inFlight) return inFlight;
    const startedAt = generation;

    const task = locks
      ? locks.request(options.name, async () => {
          // Another tab renewed while this one waited for the lock.
          if (latest && latest.generation > startedAt) return latest.value;
          return renewAndShare();
        })
      : renewAndShare();

    inFlight = (task as Promise<T>).finally(() => {
      inFlight = null;
    });
    return inFlight;
  }

  return {
    run,
    dispose: () => channel?.close(),
  };
}
