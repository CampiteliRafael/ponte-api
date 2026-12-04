'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '@/components/auth-provider';
import { NotificationBell } from '@/components/notification-bell';
import { closeOtherSessions } from '@/lib/auth-client';

type NavigationItem = {
  label: string;
  href: string;
};

function getNavigationItems(
  role: 'CLIENT' | 'PROVIDER' | 'ADMIN' | 'SUPER_ADMIN',
): NavigationItem[] {
  if (role === 'CLIENT') {
    return [
      { label: 'Início', href: '/' },
      { label: 'Solicitações', href: '/requests' },
      { label: 'Prestadores', href: '/providers' },
      { label: 'Contratações', href: '/contracts' },
      { label: 'Ocorrências', href: '/occurrences' },
    ];
  }

  if (role === 'PROVIDER') {
    return [
      { label: 'Início', href: '/' },
      { label: 'Oportunidades', href: '/requests' },
      { label: 'Minhas propostas', href: '/proposals' },
      { label: 'Contratações', href: '/contracts' },
      { label: 'Meu perfil', href: '/profile' },
      { label: 'Ocorrências', href: '/occurrences' },
    ];
  }

  return [
    { label: 'Início', href: '/' },
    { label: 'Painel de ocorrências', href: '/admin/occurrences' },
    { label: 'Consultar usuários', href: '/admin/users' },
    ...(role === 'SUPER_ADMIN'
      ? [{ label: 'Contas administrativas', href: '/admin/accounts' }]
      : []),
  ];
}

function roleLabel(role: 'CLIENT' | 'PROVIDER' | 'ADMIN' | 'SUPER_ADMIN') {
  switch (role) {
    case 'CLIENT':
      return 'Cliente';
    case 'PROVIDER':
      return 'Prestador';
    case 'ADMIN':
      return 'Administrador';
    case 'SUPER_ADMIN':
      return 'Superadministrador';
  }
}

export function AuthenticatedAppLayout({ children }: { children: ReactNode }) {
  const { user, loading, sessionError, signOut } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const isHome = pathname === '/';
  const isClientOrProvider =
    user?.role === 'CLIENT' || user?.role === 'PROVIDER';
  const showNotificationButton = !(
    isHome &&
    isClientOrProvider &&
    !user?.passwordChangeRequired
  );

  useEffect(() => {
    if (loading || sessionError) return;
    if (!user) {
      // The initial-password screen owns the unauthenticated transition after
      // a successful password change. Its form redirects ordinary expired
      // sessions and preserves the passwordChanged confirmation URL.
      if (pathname !== '/auth/initial-password') router.replace('/login');
      return;
    }
    if (user.passwordChangeRequired && pathname !== '/auth/initial-password') {
      router.replace('/auth/initial-password');
    }
  }, [loading, pathname, router, sessionError, user]);

  useEffect(() => {
    if (!accountMenuOpen) return;
    function handlePointerDown(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !accountMenuRef.current?.contains(event.target)
      ) {
        setAccountMenuOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setAccountMenuOpen(false);
    }
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [accountMenuOpen]);

  async function handleCloseOtherSessions() {
    setError('');
    setNotice('');
    try {
      const closedCount = await closeOtherSessions();
      setNotice(`${closedCount} outra(s) sessão(ões) encerrada(s).`);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível encerrar as outras sessões.',
      );
    }
  }

  async function handleSignOut() {
    setError('');
    try {
      await signOut();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível encerrar a sessão.',
      );
    }
  }

  if (loading || sessionError || !user) {
    return (
      <main className="app-session-loading" role="status">
        {sessionError
          ? 'Não foi possível confirmar sua sessão. Tente novamente pelo aviso de sessão.'
          : 'Verificando sua sessão...'}
      </main>
    );
  }

  const navigationItems = user.passwordChangeRequired
    ? []
    : getNavigationItems(user.role);

  return (
    <div className="authenticated-app-shell">
      <a className="skip-link" href="#main-content">
        Pular para o conteúdo
      </a>
      <header className="app-header">
        <div className="app-header-inner">
          <div className="app-header-top">
            <Link className="public-brand" href="/" aria-label="Ponte, início">
              <span className="brand-mark" aria-hidden="true">
                J
              </span>
              <span>
                juntos<span className="brand-accent">e</span>faz
              </span>
            </Link>
            <div className="app-header-actions">
              {showNotificationButton && !user.passwordChangeRequired ? (
                <NotificationBell />
              ) : null}
              <div className="app-account-menu" ref={accountMenuRef}>
                <button
                  aria-controls={
                    accountMenuOpen ? 'app-account-popover' : undefined
                  }
                  aria-expanded={accountMenuOpen}
                  aria-label={`Conta de ${user.fullName}`}
                  className="app-account-trigger"
                  onClick={() => setAccountMenuOpen((current) => !current)}
                  type="button"
                >
                  <span className="private-avatar" aria-hidden="true">
                    {user.fullName.trim().charAt(0).toUpperCase()}
                  </span>
                  <span className="app-account-label">
                    <strong>{user.fullName}</strong>
                    <small>{roleLabel(user.role)}</small>
                  </span>
                  <span className="app-account-chevron" aria-hidden="true">
                    ▾
                  </span>
                </button>
                {accountMenuOpen ? (
                  <div
                    className="app-account-popover"
                    id="app-account-popover"
                    role="region"
                    aria-label="Opções da conta"
                  >
                    <p>{user.email}</p>
                    <button
                      className="app-account-action"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        void handleCloseOtherSessions();
                      }}
                      type="button"
                    >
                      Encerrar outras sessões
                    </button>
                    <button
                      className="app-account-action"
                      onClick={() => void handleSignOut()}
                      type="button"
                    >
                      Sair
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
          {navigationItems.length ? (
            <nav className="app-primary-nav" aria-label="Navegação principal">
              {navigationItems.map((item) => {
                const active =
                  item.href === '/'
                    ? isHome
                    : pathname === item.href ||
                      pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    aria-current={active ? 'page' : undefined}
                    className={
                      active
                        ? 'app-nav-link app-nav-link-active'
                        : 'app-nav-link'
                    }
                    href={item.href}
                    key={item.href}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          ) : null}
        </div>
      </header>
      <div className="app-page-content" id="main-content" tabIndex={-1}>
        {children}
        {notice ? (
          <p className="app-session-notice" role="status">
            {notice}
          </p>
        ) : null}
        {error ? (
          <p className="auth-error app-session-action-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}
