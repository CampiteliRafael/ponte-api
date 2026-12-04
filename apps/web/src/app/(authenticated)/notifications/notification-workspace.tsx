'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type AppNotification,
  type NotificationPage,
} from '@/lib/notification-client';

function formatDate(value: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(value));
}

export function NotificationWorkspace() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [result, setResult] = useState<NotificationPage | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [busyAll, setBusyAll] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setResult(await listNotifications(page));
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível carregar suas notificações.',
      );
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    void refresh();
  }, [authLoading, user, router, refresh]);

  async function openNotification(notification: AppNotification) {
    setBusyId(notification.id);
    setError('');
    try {
      if (!notification.readAt) {
        await markNotificationRead(notification.id);
      }
      if (notification.href) {
        router.push(notification.href);
      } else {
        await refresh();
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível abrir a notificação.',
      );
    } finally {
      setBusyId('');
    }
  }

  async function markAllRead() {
    setBusyAll(true);
    setError('');
    try {
      await markAllNotificationsRead();
      await refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível atualizar as notificações.',
      );
    } finally {
      setBusyAll(false);
    }
  }

  if (authLoading || !user) {
    return (
      <main className="requests-page">
        <p role="status">Verificando sua sessão...</p>
      </main>
    );
  }

  return (
    <main className="requests-page">
      <header className="requests-header">
        <div>
          <h1>Notificações</h1>
          <p>Acompanhe atualizações das suas solicitações e contratações.</p>
        </div>
        <div className="notification-actions">
          <button
            className="auth-button"
            type="button"
            disabled={busyAll || !result?.unreadCount}
            onClick={() => void markAllRead()}
          >
            Marcar todas como lidas
          </button>
        </div>
      </header>

      {error ? (
        <p className="auth-error" role="alert">
          {error}
        </p>
      ) : null}

      <section className="requests-panel" aria-label="Lista de notificações">
        <h2>
          {result
            ? `${result.total} notificações · ${result.unreadCount} não lidas`
            : 'Suas notificações'}
        </h2>
        {loading ? (
          <p role="status">Carregando notificações...</p>
        ) : result?.items.length ? (
          <div className="requests-list">
            {result.items.map((notification) => (
              <article
                className={`request-card notification-card${notification.readAt ? '' : ' notification-unread'}`}
                key={notification.id}
              >
                <div className="request-card-heading">
                  <h3>{notification.title}</h3>
                  {!notification.readAt ? (
                    <span className="request-status">Não lida</span>
                  ) : null}
                </div>
                <p>{notification.message}</p>
                <div className="notification-footer">
                  <time dateTime={notification.createdAt}>
                    {formatDate(notification.createdAt)}
                  </time>
                  <button
                    className="auth-button auth-button-secondary"
                    type="button"
                    disabled={busyId === notification.id}
                    onClick={() => void openNotification(notification)}
                  >
                    {busyId === notification.id
                      ? 'Abrindo...'
                      : notification.href
                        ? 'Abrir'
                        : 'Marcar como lida'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="auth-muted">Você não possui notificações.</p>
        )}
      </section>

      {result && result.totalPages > 1 ? (
        <nav className="notification-pagination" aria-label="Paginação">
          <button
            className="auth-button auth-button-secondary"
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => setPage((current) => current - 1)}
          >
            Anterior
          </button>
          <span>
            Página {result.page} de {result.totalPages}
          </span>
          <button
            className="auth-button auth-button-secondary"
            type="button"
            disabled={page >= result.totalPages || loading}
            onClick={() => setPage((current) => current + 1)}
          >
            Próxima
          </button>
        </nav>
      ) : null}
    </main>
  );
}
