'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/components/auth-provider';
import { login } from '@/lib/auth-client';

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { user, loading, refresh, establishSession } = useAuth();
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [passwordChanged, setPasswordChanged] = useState(false);
  const [sessionValidated, setSessionValidated] = useState(false);
  const initialAuthCheckPending = useRef(loading);

  useEffect(() => {
    setPasswordChanged(
      new URLSearchParams(window.location.search).get('passwordChanged') ===
        '1',
    );
  }, []);

  useEffect(() => {
    if (initialAuthCheckPending.current) return;
    let active = true;
    void refresh().finally(() => {
      if (active) setSessionValidated(true);
    });
    return () => {
      active = false;
    };
  }, [refresh]);

  useEffect(() => {
    if (initialAuthCheckPending.current && !loading) {
      setSessionValidated(true);
    }
  }, [loading]);

  useEffect(() => {
    if (!sessionValidated || loading || !user) return;

    if (user.passwordChangeRequired) {
      router.replace('/auth/initial-password');
      return;
    }

    if (user.passwordChangeRequired) {
      router.replace('/auth/initial-password');
      return;
    }

    router.replace(
      user.role === 'CLIENT' || user.role === 'PROVIDER' ? '/requests' : '/',
    );
  }, [loading, user, router, sessionValidated]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setPending(true);
    try {
      const result = await login({ email, password });
      setPassword('');
      // The login response is authoritative and already includes the user.
      // Publish it to AuthProvider before its protected layout can redirect
      // based on the pre-login anonymous session snapshot.
      establishSession(result.user);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível entrar. Tente novamente.',
      );
    } finally {
      setPending(false);
    }
  }

  if (!sessionValidated || loading || user) {
    return (
      <div className="auth-feedback" role="status">
        Redirecionando para sua área...
      </div>
    );
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit}>
      <label htmlFor="email">E-mail</label>
      <input
        autoComplete="email"
        id="email"
        name="email"
        onChange={(event) => setEmail(event.target.value)}
        required
        type="email"
        value={email}
      />
      <label htmlFor="password">Senha</label>
      <input
        autoComplete="current-password"
        id="password"
        name="password"
        onChange={(event) => setPassword(event.target.value)}
        required
        type="password"
        value={password}
      />
      {error ? (
        <p className="auth-error" role="alert">
          {error}
        </p>
      ) : null}
      {passwordChanged ? (
        <p className="auth-muted" role="status">
          Senha alterada. Entre usando sua nova senha.
        </p>
      ) : null}
      <button className="auth-button" disabled={pending} type="submit">
        {pending ? 'Entrando...' : 'Entrar'}
      </button>
      <p className="auth-muted">
        Recuperação de senha: simulação desativada nesta versão.
      </p>
      <Link href="/account-review">Solicitar revisão de bloqueio</Link>
    </form>
  );
}
