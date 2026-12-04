'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { useAuth } from '@/components/auth-provider';
import { AuthenticatedAppLayout } from '@/components/authenticated-app-layout';

function PublicHeader({ pathname }: { pathname: string }) {
  const isHome = pathname === '/';

  return (
    <header className="public-site-header">
      <div className="public-site-header-inner">
        <Link className="public-brand" href="/" aria-label="Ponte, início">
          <span className="brand-mark" aria-hidden="true">
            J
          </span>
          <span>
            juntos<span className="brand-accent">e</span>faz
          </span>
        </Link>
        <nav className="public-site-nav" aria-label="Navegação pública">
          {isHome ? (
            <>
              <a href="#como-funciona">Como funciona</a>
              <a href="#categorias">Categorias</a>
            </>
          ) : (
            <Link href="/">Início</Link>
          )}
        </nav>
        <div className="public-site-actions">
          <Link className="public-login-link" href="/login">
            Entrar
          </Link>
          <Link className="public-button public-button-small" href="/register">
            Criar conta
          </Link>
        </div>
      </div>
    </header>
  );
}

export function PublicAppLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user } = useAuth();

  if (pathname === '/' && user) {
    return <AuthenticatedAppLayout>{children}</AuthenticatedAppLayout>;
  }

  return (
    <div className="public-app-shell">
      <a className="skip-link" href="#main-content">
        Pular para o conteúdo
      </a>
      <PublicHeader pathname={pathname} />
      <div className="public-app-content" id="main-content" tabIndex={-1}>
        {children}
      </div>
    </div>
  );
}
