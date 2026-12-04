'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import { changeInitialPassword, logout } from '@/lib/auth-client';

export function InitialPasswordForm() {
  const router = useRouter();
  const { user, loading, sessionError, clearSession } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [changed, setChanged] = useState(false);

  useEffect(() => {
    if (loading || sessionError || user || changed) return;
    router.replace('/login');
  }, [changed, loading, router, sessionError, user]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (newPassword !== confirmation) {
      setError('A confirmação não corresponde à nova senha.');
      return;
    }

    setPending(true);
    try {
      await changeInitialPassword({ currentPassword, newPassword });
      // The password change revokes the temporary session. Clear local auth
      // state without querying /auth/me, which now correctly returns 401.
      setChanged(true);
      clearSession();
      setCurrentPassword('');
      setNewPassword('');
      setConfirmation('');
      router.replace('/login?passwordChanged=1');
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível alterar a senha. Tente novamente.',
      );
    } finally {
      setPending(false);
    }
  }

  async function handleLogout() {
    setError('');
    setPending(true);
    try {
      await logout();
      router.replace('/login');
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível encerrar a sessão.',
      );
    } finally {
      setPending(false);
    }
  }

  if (loading) {
    return (
      <div className="auth-feedback" role="status">
        Verificando sua sessão...
      </div>
    );
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit}>
      <label htmlFor="current-password">Senha temporária</label>
      <input
        autoComplete="current-password"
        id="current-password"
        onChange={(event) => setCurrentPassword(event.target.value)}
        required
        type="password"
        value={currentPassword}
      />
      <label htmlFor="new-password">Nova senha</label>
      <input
        autoComplete="new-password"
        id="new-password"
        maxLength={1024}
        onChange={(event) => setNewPassword(event.target.value)}
        required
        type="password"
        value={newPassword}
      />
      <label htmlFor="password-confirmation">Confirme a nova senha</label>
      <input
        autoComplete="new-password"
        id="password-confirmation"
        maxLength={1024}
        onChange={(event) => setConfirmation(event.target.value)}
        required
        type="password"
        value={confirmation}
      />
      {error ? (
        <p className="auth-error" role="alert">
          {error}
        </p>
      ) : null}
      {changed ? (
        <p className="auth-muted" role="status">
          Senha alterada. Abrindo sua área administrativa...
        </p>
      ) : null}
      <button className="auth-button" disabled={pending} type="submit">
        {pending ? 'Salvando...' : 'Salvar nova senha'}
      </button>
      <button
        className="auth-button auth-button-secondary"
        disabled={pending}
        onClick={() => void handleLogout()}
        type="button"
      >
        Sair
      </button>
    </form>
  );
}
