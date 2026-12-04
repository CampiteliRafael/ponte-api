'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '@/components/auth-provider';
import {
  searchProviders,
  type PublicProviderProfile,
  type ProviderSearch,
} from '@/lib/provider-client';
import type { ProviderServiceCategory } from '@/lib/auth-client';

const categories: Array<[ProviderServiceCategory, string]> = [
  ['TECHNOLOGY', 'Tecnologia e informática'],
  ['HOME_REPAIRS', 'Reformas e reparos'],
  ['CLEANING_MAINTENANCE', 'Limpeza e manutenção'],
  ['DESIGN_COMMUNICATION', 'Design e comunicação'],
  ['LESSONS_CONSULTING', 'Aulas e consultoria'],
  ['OTHER', 'Outros serviços'],
];

export function ProviderDirectory() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [items, setItems] = useState<PublicProviderProfile[]>([]);
  const [query, setQuery] = useState<ProviderSearch>({ page: 1, pageSize: 10 });
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [totalResults, setTotalResults] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (next: ProviderSearch) => {
    setBusy(true);
    setError('');
    try {
      const result = await searchProviders(next);
      setItems(result.items);
      setTotalPages(result.pagination.totalPages);
      setTotalResults(result.pagination.total);
      setPage(result.pagination.page);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível buscar prestadores.',
      );
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    if (user.role !== 'CLIENT') {
      router.replace('/');
      return;
    }
    void load({ page: 1, pageSize: 10 });
  }, [authLoading, user, router, load]);

  function update<K extends keyof ProviderSearch>(
    key: K,
    value: ProviderSearch[K],
  ) {
    setQuery((current) => ({ ...current, [key]: value, page: 1 }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void load({ ...query, page: 1 });
  }

  if (authLoading)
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
          <h1>Encontrar prestadores</h1>
          <p>Busque profissionais por serviço, localização e modalidade.</p>
        </div>
        <Link
          className="auth-button auth-button-secondary auth-button-link"
          href="/requests"
        >
          Minhas solicitações
        </Link>
      </header>
      <section className="requests-panel">
        <form className="auth-form providers-filters" onSubmit={submit}>
          <label>
            Nome profissional
            <input
              value={query.name ?? ''}
              onChange={(event) => update('name', event.target.value)}
            />
          </label>
          <label>
            Categoria
            <select
              value={query.category ?? ''}
              onChange={(event) =>
                update(
                  'category',
                  event.target.value as ProviderServiceCategory | '',
                )
              }
            >
              <option value="">Todas</option>
              {categories.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Modalidade
            <select
              value={query.mode ?? ''}
              onChange={(event) =>
                update(
                  'mode',
                  event.target.value as 'IN_PERSON' | 'REMOTE' | '',
                )
              }
            >
              <option value="">Todas</option>
              <option value="IN_PERSON">Presencial</option>
              <option value="REMOTE">Remoto</option>
            </select>
          </label>
          <label>
            Cidade
            <input
              value={query.city ?? ''}
              onChange={(event) => update('city', event.target.value)}
            />
          </label>
          <label>
            Estado
            <input
              maxLength={80}
              value={query.state ?? ''}
              onChange={(event) => update('state', event.target.value)}
            />
          </label>
          <button className="auth-button" disabled={busy} type="submit">
            {busy ? 'Buscando...' : 'Buscar prestadores'}
          </button>
        </form>
      </section>
      {error ? (
        <p className="auth-error" role="alert">
          {error}
        </p>
      ) : null}
      <section className="requests-panel">
        <div className="requests-list-heading">
          <h2>Prestadores disponíveis</h2>
          <span>{totalResults} resultado(s)</span>
        </div>
        {busy ? (
          <p role="status">Buscando prestadores...</p>
        ) : items.length === 0 && !error ? (
          <p className="auth-muted">
            Nenhum prestador encontrado para os filtros informados.
          </p>
        ) : null}
        <div className="requests-list">
          {items.map((item) => (
            <article className="request-card" key={item.id}>
              <div className="request-card-heading">
                <h3>{item.professionalName}</h3>
                <span className="request-status request-status-open">
                  Perfil ativo
                </span>
              </div>
              <p>{item.servicesDescription}</p>
              <dl>
                <div>
                  <dt>Atuação</dt>
                  <dd>
                    {[item.city, item.state].filter(Boolean).join(' - ') ||
                      'Localização não informada'}
                  </dd>
                </div>
                <div>
                  <dt>Modalidades</dt>
                  <dd>
                    {item.serviceModes
                      .map((mode) =>
                        mode === 'IN_PERSON' ? 'Presencial' : 'Remoto',
                      )
                      .join(', ') || 'Não informadas'}
                  </dd>
                </div>
                <div>
                  <dt>Categorias</dt>
                  <dd>
                    {item.serviceCategories
                      .map(
                        (category) =>
                          categories.find(
                            ([value]) => value === category,
                          )?.[1] ?? category,
                      )
                      .join(', ') || 'Não informadas'}
                  </dd>
                </div>
              </dl>
              <Link
                className="auth-button auth-button-secondary auth-button-link"
                href={`/providers/${item.id}`}
              >
                Ver perfil
              </Link>
            </article>
          ))}
        </div>
        <div className="requests-pagination">
          <button
            className="auth-button auth-button-secondary"
            disabled={busy || page <= 1}
            onClick={() => void load({ ...query, page: page - 1 })}
            type="button"
          >
            Anterior
          </button>
          <span>
            Página {page} de {Math.max(totalPages, 1)}
          </span>
          <button
            className="auth-button auth-button-secondary"
            disabled={busy || page >= totalPages}
            onClick={() => void load({ ...query, page: page + 1 })}
            type="button"
          >
            Próxima
          </button>
        </div>
      </section>
    </main>
  );
}
