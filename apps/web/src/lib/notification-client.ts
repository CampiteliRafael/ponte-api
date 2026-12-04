export type NotificationType =
  | 'PROPOSAL_RECEIVED'
  | 'PROPOSAL_ACCEPTED'
  | 'PROPOSAL_REJECTED'
  | 'PAYMENT_CONFIRMED'
  | 'PAYMENT_FAILED'
  | 'SERVICE_COMPLETED'
  | 'FINAL_PAYMENT_OVERDUE';

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  resourceType: 'SERVICE_REQUEST' | 'PROPOSAL' | 'CONTRACT';
  resourceId: string;
  createdAt: string;
  readAt: string | null;
  expiresAt: string;
  href: string | null;
}

export interface NotificationPage {
  items: AppNotification[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  unreadCount: number;
}

export class NotificationApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'NotificationApiError';
  }
}

async function readResponse<T>(response: Response): Promise<T> {
  const payload = (await response.json().catch(() => null)) as {
    message?: string | string[];
  } | null;
  if (!response.ok) {
    const message = Array.isArray(payload?.message)
      ? payload.message.join(', ')
      : payload?.message;
    throw new NotificationApiError(
      message ?? 'Não foi possível carregar as notificações.',
      response.status,
    );
  }
  return payload as T;
}

async function getCsrfToken(): Promise<string> {
  const response = await fetch('/api/auth/csrf', {
    credentials: 'include',
    cache: 'no-store',
  });
  return readResponse<{ csrfToken: string }>(response).then(
    (payload) => payload.csrfToken,
  );
}

async function mutate<T>(path: string, method: 'PATCH' | 'POST'): Promise<T> {
  const token = await getCsrfToken();
  const response = await fetch(`/api/${path}`, {
    method,
    credentials: 'include',
    cache: 'no-store',
    headers: { 'X-CSRF-Token': token },
  });
  const payload = await readResponse<T>(response);
  window.dispatchEvent(new Event('notifications:updated'));
  return payload;
}

export async function listNotifications(
  page = 1,
  pageSize = 20,
): Promise<NotificationPage> {
  const query = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
  });
  const response = await fetch(`/api/notifications?${query}`, {
    credentials: 'include',
    cache: 'no-store',
  });
  return readResponse<NotificationPage>(response);
}

export async function getUnreadNotificationCount(): Promise<number> {
  const response = await fetch('/api/notifications/unread-count', {
    credentials: 'include',
    cache: 'no-store',
  });
  const payload = await readResponse<{ unreadCount: number }>(response);
  return payload.unreadCount;
}

export function markNotificationRead(notificationId: string) {
  return mutate(
    `notifications/${encodeURIComponent(notificationId)}/read`,
    'PATCH',
  );
}

export function markAllNotificationsRead() {
  return mutate('notifications/read-all', 'POST');
}
