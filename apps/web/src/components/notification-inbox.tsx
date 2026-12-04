'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import {
  listNotifications,
  markNotificationRead,
  type AppNotification,
} from '@/lib/notification-client';

function formatDate(value: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(value));
}

export function NotificationInbox() {
  const router = useRouter();
  const { user } = useAuth();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await listNotifications(1, 4);
      setItems(result.items);
      setUnreadCount(result.unreadCount);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível carregar as notificações.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    void refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener('notifications:updated', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      window.removeEventListener('notifications:updated', refresh);
    };
  }, [refresh, user]);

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

  return (
    <section
      aria-labelledby="dashboard-notifications-title"
      className="dashboard-notifications"
    >
      <header className="dashboard-notifications-header">
        <div>
          <span className="eyebrow">Atualizações</span>
          <h2 id="dashboard-notifications-title">Notificações</h2>
          <p>
            {error
              ? 'A contagem está indisponível.'
              : `${unreadCount} ${unreadCount === 1 ? 'não lida' : 'não lidas'}`}
          </p>
        </div>
        <Link className="dashboard-notifications-link" href="/notifications">
          Ver todas
        </Link>
      </header>
      {error ? (
        <div className="dashboard-notifications-state" role="alert">
          <p>{error}</p>
          <button
            className="dashboard-notifications-retry"
            onClick={() => void refresh()}
            type="button"
          >
            Tentar novamente
          </button>
        </div>
      ) : loading ? (
        <p className="dashboard-notifications-state" role="status">
          Carregando notificações...
        </p>
      ) : items.length ? (
        <ul className="dashboard-notification-list">
          {items.map((notification) => (
            <li key={notification.id}>
              <button
                className={`dashboard-notification-item${notification.readAt ? '' : ' dashboard-notification-unread'}`}
                disabled={busyId === notification.id}
                onClick={() => void openNotification(notification)}
                type="button"
              >
                <span>
                  <strong>{notification.title}</strong>
                  <span>{notification.message}</span>
                  <time dateTime={notification.createdAt}>
                    {formatDate(notification.createdAt)}
                  </time>
                </span>
                {!notification.readAt ? (
                  <span
                    aria-hidden="true"
                    className="notification-unread-dot"
                  />
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="dashboard-notifications-state">
          Você não possui notificações.
        </p>
      )}
    </section>
  );
}
