'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useRouter } from 'next/navigation';
import { getCurrentUser, logout, type AuthUser } from '@/lib/auth-client';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  sessionError: string | null;
  refresh: () => Promise<void>;
  establishSession: (authenticatedUser: AuthUser) => void;
  clearSession: () => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const refreshSequence = useRef(0);

  const refresh = useCallback(async () => {
    const sequence = ++refreshSequence.current;
    setLoading(true);
    setSessionError(null);
    try {
      const currentUser = await getCurrentUser();
      // A newer login/logout/refresh owns the session state. An older request
      // must never overwrite the result of that newer operation.
      if (sequence !== refreshSequence.current) return;
      setUser(currentUser);
      setLoading(false);
    } catch {
      if (sequence !== refreshSequence.current) return;
      // An unavailable session endpoint is not proof that the user is logged
      // out. Finish the loading state, preserve the unresolved session, and
      // allow the user to retry instead of leaving the UI permanently loading.
      setSessionError(
        'Não foi possível verificar sua sessão. Verifique sua conexão e tente novamente.',
      );
      setLoading(false);
    }
  }, []);

  const establishSession = useCallback((authenticatedUser: AuthUser) => {
    // The successful login response already contains the authenticated user.
    // Use it directly instead of making a second /auth/me request that could
    // fail or race with the initial session lookup.
    refreshSequence.current += 1;
    setUser(authenticatedUser);
    setSessionError(null);
    setLoading(false);
  }, []);

  const clearSession = useCallback(() => {
    // Clear local authentication after an operation that revokes the current
    // session (for example, changing the mandatory temporary password).
    refreshSequence.current += 1;
    setUser(null);
    setSessionError(null);
    setLoading(false);
  }, []);

  const signOut = useCallback(async () => {
    refreshSequence.current += 1;
    await logout();
    setUser(null);
    setSessionError(null);
    setLoading(false);
    router.replace('/login');
  }, [router]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        sessionError,
        refresh,
        establishSession,
        clearSession,
        signOut,
      }}
    >
      {children}
      {sessionError ? (
        <div className="session-error-banner" role="alert">
          <span>{sessionError}</span>
          <button onClick={() => void refresh()} type="button">
            Tentar novamente
          </button>
        </div>
      ) : null}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider.');
  }
  return context;
}
