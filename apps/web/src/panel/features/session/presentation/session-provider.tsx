'use client';

import {
  type ApiClient,
  type AuthUser,
  createApiClient,
  createRenewalCoordinator,
  jwtExpiresAt,
  type Membership,
  type MembershipBusiness,
  type RenewalCoordinator,
  type SignedInSession,
} from '@cumavi-pos/api-client';
import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { panelConfig } from '@/panel/shared/config';
import { authRepository } from '../data';

export type SessionState =
  | { status: 'loading' }
  | { status: 'unavailable' }
  | { status: 'signedOut'; expired?: boolean }
  | { status: 'signedIn'; user: AuthUser; memberships: Membership[] };

interface SessionContextValue {
  state: SessionState;
  /** API client with this session's token (the active business adds its context). */
  api: ApiClient;
  signInWithPassword(email: string, password: string): Promise<void>;
  /** New password; the backend closes the other sessions and this one goes on with new tokens. */
  changePassword(currentPassword: string, newPassword: string): Promise<void>;
  signOut(): Promise<void>;
  /** Keeps the session's copy of a business in sync after editing its profile. */
  updateBusiness(businessId: string, changes: Partial<MembershipBusiness>): void;
  /** Old slugs renamed in this session → business id, so old panel links keep working. */
  slugAliases: Readonly<Record<string, string>>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

/** Renew a minute before the access token (15 min) expires. */
const RENEW_BEFORE_MS = 60_000;

// Access token of this page. Requests read it; renders never do, so it lives
// outside React state (one session per page).
const accessToken: { current: string | null } = { current: null };

// One coordinator per page: every renewal of this tab goes through it, and it
// talks to the other tabs (docs/paneles/README.md §6).
let coordinator: RenewalCoordinator<string | null> | null = null;
const tokenListeners = new Set<(token: string | null) => void>();

/** This page's access token, for clients that are not the API client (the realtime socket). */
export function currentAccessToken(): string | null {
  return accessToken.current;
}

function renewalCoordinator(): RenewalCoordinator<string | null> {
  coordinator ??= createRenewalCoordinator<string | null>({
    name: 'cumavi-panel-session',
    renew: () => authRepository().renew(),
    onRenewedElsewhere: (token) => tokenListeners.forEach((listener) => listener(token)),
  });
  return coordinator;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<SessionState>({ status: 'loading' });
  const [tokenExpiresAt, setTokenExpiresAt] = useState<number | null>(null);
  const [slugAliases, setSlugAliases] = useState<Record<string, string>>({});

  const setToken = useCallback((token: string | null) => {
    accessToken.current = token;
    setTokenExpiresAt(token ? jwtExpiresAt(token) : null);
  }, []);

  const endSession = useCallback(
    (expired: boolean) => {
      setToken(null);
      queryClient.clear();
      setState({ status: 'signedOut', expired });
    },
    [queryClient, setToken],
  );

  const start = useCallback(
    (session: SignedInSession) => {
      setToken(session.accessToken);
      setState({ status: 'signedIn', user: session.user, memberships: session.memberships });
    },
    [setToken],
  );

  const renewAccessToken = useCallback(async () => {
    const token = await renewalCoordinator().run();
    setToken(token);
    return token;
  }, [setToken]);

  // Another tab renewed (keep its token) or found the session gone (sign out here too).
  useEffect(() => {
    const listener = (token: string | null) => {
      if (token) setToken(token);
      else if (accessToken.current) endSession(true);
    };
    tokenListeners.add(listener);
    return () => {
      tokenListeners.delete(listener);
    };
  }, [endSession, setToken]);

  // Restore the session when the panel opens.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const token = await renewalCoordinator().run();
        if (cancelled) return;
        if (!token) {
          setState({ status: 'signedOut' });
          return;
        }
        const session = await authRepository().loadSession(token);
        if (!cancelled) start(session);
      } catch {
        if (!cancelled) setState({ status: 'unavailable' });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [start]);

  // Renew shortly before the token expires, so requests rarely meet a 401.
  useEffect(() => {
    if (state.status !== 'signedIn' || !tokenExpiresAt) return;
    const delay = Math.max(tokenExpiresAt - Date.now() - RENEW_BEFORE_MS, 0);
    const timer = window.setTimeout(() => {
      renewAccessToken()
        .then((token) => {
          if (!token) endSession(true);
        })
        .catch(() => {
          // Offline: the next request retries the renewal.
        });
    }, delay);
    return () => window.clearTimeout(timer);
  }, [state.status, tokenExpiresAt, renewAccessToken, endSession]);

  const api = useMemo(
    () =>
      createApiClient({
        baseUrl: panelConfig.apiUrl,
        getAccessToken: () => accessToken.current,
        renewAccessToken,
        onSessionExpired: () => endSession(true),
      }),
    [renewAccessToken, endSession],
  );

  const value = useMemo<SessionContextValue>(
    () => ({
      state,
      api,
      signInWithPassword: async (email, password) =>
        start(await authRepository().signInWithPassword(email, password)),
      changePassword: async (currentPassword, newPassword) =>
        start(await authRepository().changePassword(accessToken.current ?? '', currentPassword, newPassword)),
      signOut: async () => {
        await authRepository()
          .signOut(accessToken.current)
          .catch(() => undefined);
        endSession(false);
      },
      slugAliases,
      updateBusiness: (businessId, changes) => {
        if (state.status === 'signedIn' && changes.slug) {
          const previous = state.memberships.find((membership) => membership.business.id === businessId);
          const oldSlug = previous?.business.slug;
          if (oldSlug && oldSlug !== changes.slug) {
            setSlugAliases((aliases) => ({ ...aliases, [oldSlug]: businessId }));
          }
        }
        setState((current) =>
          current.status === 'signedIn'
            ? {
                ...current,
                memberships: current.memberships.map((membership) =>
                  membership.business.id === businessId
                    ? { ...membership, business: { ...membership.business, ...changes } }
                    : membership,
                ),
              }
            : current,
        );
      },
    }),
    [state, api, start, endSession, slugAliases],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext);
  if (!context) throw new Error('useSession must be used inside SessionProvider');
  return context;
}

/** The signed-in person; only call it below SessionGate. */
export function useSignedInSession(): Extract<SessionState, { status: 'signedIn' }> {
  const { state } = useSession();
  if (state.status !== 'signedIn') throw new Error('useSignedInSession needs a signed-in session');
  return state;
}
