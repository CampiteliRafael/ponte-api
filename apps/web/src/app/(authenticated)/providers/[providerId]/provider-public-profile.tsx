'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import {
  getPublicProvider,
  type PublicProviderProfile,
} from '@/lib/provider-client';
import type { ProviderServiceCategory } from '@/lib/auth-client';

const labels: Record<ProviderServiceCategory, string> = {
  TECHNOLOGY: 'Tecnologia e informática',
  HOME_REPAIRS: 'Reformas e reparos',
  CLEANING_MAINTENANCE: 'Limpeza e manutenção',
  DESIGN_COMMUNICATION: 'Design e comunicação',
  LESSONS_CONSULTING: 'Aulas e consultoria',
  OTHER: 'Outros serviços',
};

export function ProviderPublicProfile({ providerId }: { providerId: string }) {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [profile, setProfile] = useState<PublicProviderProfile | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    if (user.role !== 'CLIENT') {
      router.replace('/');
      return;
    }

    let active = true;
    void getPublicProvider(providerId)
      .then((result) => {
        if (active) setProfile(result);
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : 'Não foi possível carregar o perfil.',
          );
        }
      });
    return () => {
      active = false;
    };
  }, [loading, providerId, router, user]);

  if (loading)
    return (
      <main className="requests-page">
        <p role="status">Verificando sua sessão...</p>
      </main>
    );
  if (!user || user.role !== 'CLIENT') {
    return (
      <main className="requests-page">
        <p role="status">Redirecionando...</p>
      </main>
    );
  }

  return (
    <main className="requests-page">
      <header className="requests-header">
        <div>
          <h1>Perfil profissional</h1>
        </div>
        <Link
          className="auth-button auth-button-secondary auth-button-link"
          href="/providers"
        >
          Voltar à busca
        </Link>
      </header>
      {error ? (
        <p className="auth-error" role="alert">
          {error}
        </p>
      ) : null}
      {profile ? (
        <section className="requests-panel">
          <h2>{profile.professionalName}</h2>
          <p className="provider-profile-description">
            {profile.servicesDescription}
          </p>
          <dl className="provider-profile-details">
            <div>
              <dt>Localização de atuação</dt>
              <dd>
                {[profile.city, profile.state].filter(Boolean).join(' - ') ||
                  'Não informada'}
              </dd>
            </div>
            <div>
              <dt>Modalidades</dt>
              <dd>
                {profile.serviceModes
                  .map((mode) =>
                    mode === 'IN_PERSON' ? 'Presencial' : 'Remoto',
                  )
                  .join(', ') || 'Não informadas'}
              </dd>
            </div>
            <div>
              <dt>Categorias</dt>
              <dd>
                {profile.serviceCategories
                  .map((category) => labels[category])
                  .join(', ') || 'Não informadas'}
              </dd>
            </div>
          </dl>
        </section>
      ) : !error ? (
        <section className="requests-panel">
          <p role="status">Carregando perfil...</p>
        </section>
      ) : null}
    </main>
  );
}
