'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import {
  getUnreadNotificationCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type AppNotification,
} from '@/lib/notification-client';

function formatDate(value: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(value));
}

export function NotificationBell() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const rootRef = useRef<HTMLDivElement>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [countLoading, setCountLoading] = useState(true);
  const [countError, setCountError] = useState(false);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [busyAll, setBusyAll] = useState(false);

  const refreshCount = useCallback(async () => {
    if (!user) return;
    setCountLoading(true);
    try {
      setUnreadCount(await getUnreadNotificationCount());
      setCountError(false);
    } catch {
      setCountError(true);
    } finally {
      setCountLoading(false);
    }
  }, [user]);

  const refreshList = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await listNotifications(1, 5);
      setItems(result.items);
      setUnreadCount(result.unreadCount);
      setCountError(false);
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
    if (authLoading || !user) return;
    void refreshCount();
    window.addEventListener('focus', refreshCount);
    window.addEventListener('notifications:updated', refreshCount);
    return () => {
      window.removeEventListener('focus', refreshCount);
      window.removeEventListener('notifications:updated', refreshCount);
    };
  }, [authLoading, refreshCount, user]);

  useEffect(() => {
    if (!open) return;
    void refreshList();
  }, [open, refreshList]);

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !rootRef.current?.contains(event.target)
      ) {
        setOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  async function openNotification(notification: AppNotification) {
    setBusyId(notification.id);
    setError('');
    try {
      if (!notification.readAt) {
        await markNotificationRead(notification.id);
      }
      setOpen(false);
      if (notification.href) {
        router.push(notification.href);
      } else {
        await refreshList();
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
      await refreshList();
      await refreshCount();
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

  if (authLoading || !user) return null;

  return (
    <div className="notification-menu" ref={rootRef}>
      <button
        aria-controls="notification-popover"
        aria-expanded={open}
        aria-label={
          countError
            ? 'Notificações, contagem indisponível'
            : countLoading
              ? 'Notificações, carregando contagem'
              : unreadCount > 0
                ? `Notificações, ${unreadCount} ${unreadCount === 1 ? 'não lida' : 'não lidas'}`
                : 'Notificações'
        }
        className="notification-trigger"
        onClick={() => setOpen((current) => !current)}
        type="button"
      >
        <svg
          aria-hidden="true"
          fill="none"
          height="22"
          viewBox="0 0 24 24"
          width="22"
        >
          <path
            d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12h4"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.8"
          />
        </svg>
        {countError ? (
          <span className="notification-badge notification-badge-error">!</span>
        ) : !countLoading && unreadCount > 0 ? (
          <span className="notification-badge" aria-hidden="true">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        ) : null}
      </button>
      {open ? (
        <section
          aria-label="Notificações recentes"
          className="notification-popover"
          id="notification-popover"
          role="dialog"
        >
          <header className="notification-popover-header">
            <div>
              <h2>Notificações</h2>
              <p>
                {countError
                  ? 'Contagem indisponível'
                  : `${unreadCount} não lidas`}
              </p>
            </div>
            <button
              aria-label="Fechar notificações"
              className="notification-close"
              onClick={() => setOpen(false)}
              type="button"
            >
              ×
            </button>
          </header>
          {error ? (
            <div className="notification-popover-message" role="alert">
              <p>{error}</p>
              <button
                className="notification-retry"
                onClick={() => void refreshList()}
                type="button"
              >
                Tentar novamente
              </button>
            </div>
          ) : loading ? (
            <p className="notification-popover-message" role="status">
              Carregando notificações...
            </p>
          ) : items.length ? (
            <ul className="notification-preview-list">
              {items.map((notification) => (
                <li key={notification.id}>
                  <button
                    className={`notification-preview-item${notification.readAt ? '' : ' notification-preview-unread'}`}
                    disabled={busyId === notification.id}
                    onClick={() => void openNotification(notification)}
                    type="button"
                  >
                    <span className="notification-preview-copy">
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
            <p className="notification-popover-message">
              Você não possui notificações.
            </p>
          )}
          {error ? null : (
            <footer className="notification-popover-footer">
              <button
                className="notification-retry"
                disabled={busyAll || unreadCount === 0 || countError}
                onClick={() => void markAllRead()}
                type="button"
              >
                Marcar todas como lidas
              </button>
              <button
                className="notification-all-link"
                onClick={() => {
                  setOpen(false);
                  router.push('/notifications');
                }}
                type="button"
              >
                Ver todas
              </button>
            </footer>
          )}
        </section>
      ) : null}
    </div>
  );
}
