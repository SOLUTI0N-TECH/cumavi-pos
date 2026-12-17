'use client';

import {
  type ApiClient,
  type AuthUser,
  createApiClient,
  createRenewalCoordinator,
  isApiError,
  jwtExpiresAt,
  type RenewalCoordinator,
} from '@cumavi-pos/api-client';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { adminConfig } from '@/shared/config';
import { authRepository } from '../data';
import { type AdminSession, NOT_SUPERADMIN, type SuperAdmin } from '../domain/admin-session';

export type SessionState =
  | { status: 'loading' }
  | { status: 'unavailable' }
  | { status: 'signedOut'; expired?: boolean }
  /** A valid account that is no longer (or never was) part of the team. */
  | { status: 'denied' }
  | { status: 'signedIn'; user: AuthUser; admin: SuperAdmin };

interface SessionContextValue {
  state: SessionState;
  api: ApiClient;
  signInWithPassword(email: string, password: string): Promise<void>;
  /** Replaces the session: the backend closes every other one. */
  changePassword(currentPassword: string, newPassword: string): Promise<void>;
  signOut(): Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

const RENEW_BEFORE_MS = 60_000;

// Access token of this page, outside React state: requests read it, renders never do.
const accessToken: { current: string | null } = { current: null };

// One renewal at a time across tabs (rotating refresh tokens, AUT-R3).
let coordinator: RenewalCoordinator<string | null> | null = null;
const tokenListeners = new Set<(token: string | null) => void>();

function renewalCoordinator(): RenewalCoordinator<string | null> {
  coordinator ??= createRenewalCoordinator<string | null>({
    name: 'cumavi-admin-session',
    renew: () => authRepository().renew(),
    onRenewedElsewhere: (token) => tokenListeners.forEach((listener) => listener(token)),
  });
  return coordinator;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<SessionState>({ status: 'loading' });
  const [tokenExpiresAt, setTokenExpiresAt] = useState<number | null>(null);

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
    (session: AdminSession) => {
      setToken(session.accessToken);
      setState({ status: 'signedIn', user: session.user, admin: session.admin });
    },
    [setToken],
  );

  const renewAccessToken = useCallback(async () => {
    const token = await renewalCoordinator().run();
    setToken(token);
    return token;
  }, [setToken]);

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

  // Restore the session when the app opens.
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
      } catch (error) {
        if (cancelled) return;
        setState(isApiError(error) && error.code === NOT_SUPERADMIN ? { status: 'denied' } : { status: 'unavailable' });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [start]);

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
        baseUrl: adminConfig.apiUrl,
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
      signInWithPassword: async (email, password) => start(await authRepository().signInWithPassword(email, password)),
      changePassword: async (currentPassword, newPassword) =>
        start(await authRepository().changePassword(accessToken.current ?? '', currentPassword, newPassword)),
      signOut: async () => {
        await authRepository()
          .signOut(accessToken.current)
          .catch(() => undefined);
        endSession(false);
      },
    }),
    [state, api, start, endSession],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext);
  if (!context) throw new Error('useSession must be used inside SessionProvider');
  return context;
}

/** The signed-in superadmin; only call it below SessionGate. */
export function useSignedInSession(): Extract<SessionState, { status: 'signedIn' }> {
  const { state } = useSession();
  if (state.status !== 'signedIn') throw new Error('useSignedInSession needs a signed-in session');
  return state;
}
