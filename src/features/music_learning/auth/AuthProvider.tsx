import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { fetchAuthSession, getCurrentUser, signIn as amplifySignIn, signOut as amplifySignOut } from 'aws-amplify/auth';
import { ensureAmplifyConfigured } from './amplify';
import { isMusicAuthConfigured } from '../config';

export type AuthStatus = 'loading' | 'signedIn' | 'signedOut' | 'unavailable' | 'error';

interface AuthContextValue {
  status: AuthStatus;
  userId: string | null;
  email: string | null;
  error: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  getToken: () => Promise<string | undefined>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readTokenPayload(token: { payload?: Record<string, unknown> } | undefined): {
  sub?: string;
  email?: string;
} {
  const payload = token?.payload ?? {};
  return {
    sub: typeof payload.sub === 'string' ? payload.sub : undefined,
    email: typeof payload.email === 'string' ? payload.email : undefined,
  };
}

export function MusicAuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>(
    isMusicAuthConfigured ? 'loading' : 'unavailable',
  );
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!ensureAmplifyConfigured()) {
      setStatus('unavailable');
      return;
    }
    try {
      await getCurrentUser();
      const session = await fetchAuthSession();
      const idToken = session.tokens?.idToken;
      const payload = readTokenPayload(idToken);
      if (!payload.sub) {
        setStatus('signedOut');
        setUserId(null);
        setEmail(null);
        return;
      }
      setUserId(payload.sub);
      setEmail(payload.email ?? null);
      setStatus('signedIn');
      setError(null);
    } catch {
      setStatus('signedOut');
      setUserId(null);
      setEmail(null);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const signIn = useCallback(
    async (emailAddress: string, password: string) => {
      if (!ensureAmplifyConfigured()) {
        throw new Error('Cognito is not configured for this build.');
      }
      setError(null);
      const result = await amplifySignIn({ username: emailAddress.trim(), password });
      if (!result.isSignedIn) {
        const step = result.nextStep?.signInStep;
        throw new Error(
          step === 'CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED'
            ? 'This account must change its password before signing in.'
            : `Sign-in needs another step: ${step ?? 'unknown'}.`,
        );
      }
      await refresh();
    },
    [refresh],
  );

  const signOut = useCallback(async () => {
    if (ensureAmplifyConfigured()) {
      await amplifySignOut();
    }
    setStatus('signedOut');
    setUserId(null);
    setEmail(null);
  }, []);

  const getToken = useCallback(async () => {
    if (!ensureAmplifyConfigured()) {
      return undefined;
    }
    const session = await fetchAuthSession();
    return session.tokens?.idToken?.toString();
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ status, userId, email, error, signIn, signOut, getToken, refresh }),
    [status, userId, email, error, signIn, signOut, getToken, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useMusicAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error('useMusicAuth must be used inside MusicAuthProvider');
  }
  return value;
}
