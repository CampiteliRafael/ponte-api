'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';
import { useAuth } from '@/components/auth-provider';
import {
  cancelServiceRequest,
  createServiceRequest,
  listServiceRequests,
  type ServiceRequest,
  type ServiceRequestMode,
  type ServiceRequestPage,
} from '@/lib/service-request-client';
import type { ProviderServiceCategory } from '@/lib/auth-client';

const categories: Array<[ProviderServiceCategory, string]> = [
  ['TECHNOLOGY', 'Tecnologia e informática'],
  ['HOME_REPAIRS', 'Reformas e reparos'],
  ['CLEANING_MAINTENANCE', 'Limpeza e manutenção'],
  ['DESIGN_COMMUNICATION', 'Design e comunicação'],
  ['LESSONS_CONSULTING', 'Aulas e consultoria'],
  ['OTHER', 'Outros serviços'],
];

function categoryLabel(category: ServiceRequest['category']): string {
  return categories.find(([value]) => value === category)?.[1] ?? category;
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(value));
}

function defaultExecutionDate(): string {
  const date = new Date(Date.now() + 24 * 60 * 60_000);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function statusLabel(status: ServiceRequest['status']): string {
  const labels: Record<ServiceRequest['status'], string> = {
    OPEN: 'Aberta',
    CONTRACTED: 'Contratada',
    CANCELLED: 'Cancelada',
    EXPIRED: 'Expirada',
  };
  return labels[status];
}

export function ServiceRequestWorkspace() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const isClient = user?.role === 'CLIENT';
  const isProvider = user?.role === 'PROVIDER';

  const [resultPage, setResultPage] = useState<ServiceRequestPage | null>(null);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState(false);
  const [pageNumber, setPageNumber] = useState(1);
  const [category, setCategory] = useState<ProviderServiceCategory | ''>('');
  const [mode, setMode] = useState<ServiceRequestMode | ''>('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [requestCategory, setRequestCategory] =
    useState<ProviderServiceCategory>('TECHNOLOGY');
  const [requestMode, setRequestMode] =
    useState<ServiceRequestMode>('IN_PERSON');
  const [requestCity, setRequestCity] = useState('');
  const [requestState, setRequestState] = useState('');
  const [desiredExecutionAt, setDesiredExecutionAt] =
    useState(defaultExecutionDate);
  const [attachments, setAttachments] = useState<File[]>([]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const query = useMemo(
    () => ({
      page: pageNumber,
      pageSize: 10,
      ...(isProvider && category ? { category } : {}),
      ...(isProvider && mode ? { mode } : {}),
      ...(isProvider && city ? { city } : {}),
      ...(isProvider && state ? { state } : {}),
    }),
    [pageNumber, isProvider, category, mode, city, state],
  );

  const refresh = useCallback(async () => {
    if (!user || (!isClient && !isProvider)) return;

    setListLoading(true);
    setListError(false);
    setError('');
    try {
      setResultPage(await listServiceRequests(query));
    } catch (cause) {
      setListError(true);
      setResultPage(null);
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível carregar as solicitações.',
      );
    } finally {
      setListLoading(false);
    }
  }, [user, isClient, isProvider, query]);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    if (!isClient && !isProvider) {
      router.replace('/');
      return;
    }
    void refresh();
  }, [loading, user, isClient, isProvider, router, refresh]);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      attachments.length > 3 ||
      attachments.some((file) => file.size > 5 * 1024 * 1024)
    ) {
      setError('Anexe no máximo três arquivos de até 5 MB cada.');
      return;
    }

    setBusy(true);
    setError('');
    setNotice('');

    try {
      await createServiceRequest({
        title,
        description,
        category: requestCategory,
        mode: requestMode,
        city: requestMode === 'IN_PERSON' ? requestCity : null,
        state: requestMode === 'IN_PERSON' ? requestState : null,
        desiredExecutionAt: new Date(desiredExecutionAt).toISOString(),
        attachments,
      });
      setTitle('');
      setDescription('');
      setAttachments([]);
      setNotice('Solicitação publicada. Ela ficará disponível por sete dias.');
      setPageNumber(1);
      await refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível publicar a solicitação.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel(item: ServiceRequest) {
    const confirmed = window.confirm(
      'Deseja cancelar esta solicitação? As propostas pendentes serão encerradas.',
    );
    if (!confirmed) return;

    setBusy(true);
    setError('');
    setNotice('');
    try {
      await cancelServiceRequest(item.id);
      setNotice('Solicitação cancelada.');
      await refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível cancelar a solicitação.',
      );
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <main className="requests-page">
        <p role="status">Verificando sua sessão...</p>
      </main>
    );
  }

  if (!user || (!isClient && !isProvider)) {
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
          <h1>
            {isClient ? 'Minhas solicitações' : 'Solicitações disponíveis'}
          </h1>
          <p>
            {isClient
              ? 'Publique e acompanhe seus pedidos de serviço.'
              : 'Encontre oportunidades abertas para enviar propostas.'}
          </p>
        </div>
        <div className="home-actions">
          {isProvider ? (
            <Link
              className="auth-button auth-button-secondary auth-button-link"
              href="/proposals"
            >
              Minhas propostas
            </Link>
          ) : null}
          <Link
            className="auth-button auth-button-secondary auth-button-link"
            href="/contracts"
          >
            Minhas contratações
          </Link>
          <Link
            className="auth-button auth-button-secondary auth-button-link"
            href="/"
          >
            Início
          </Link>
        </div>
      </header>

      {error ? (
        <p className="auth-error" role="alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="requests-notice" role="status">
          {notice}
        </p>
      ) : null}

      {isClient ? (
        <section className="requests-panel">
          <h2>Nova solicitação</h2>
          <form className="auth-form requests-form" onSubmit={handleCreate}>
            <label htmlFor="request-title">Título</label>
            <input
              id="request-title"
              maxLength={120}
              onChange={(event) => setTitle(event.target.value)}
              required
              value={title}
            />

            <label htmlFor="request-description">Descrição do serviço</label>
            <textarea
              id="request-description"
              maxLength={5000}
              onChange={(event) => setDescription(event.target.value)}
              required
              rows={4}
              value={description}
            />

            <label htmlFor="request-category">Categoria</label>
            <select
              id="request-category"
              onChange={(event) =>
                setRequestCategory(
                  event.target.value as ProviderServiceCategory,
                )
              }
              value={requestCategory}
            >
              {categories.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>

            <label htmlFor="request-mode">Modalidade</label>
            <select
              id="request-mode"
              onChange={(event) =>
                setRequestMode(event.target.value as ServiceRequestMode)
              }
              value={requestMode}
            >
              <option value="IN_PERSON">Presencial</option>
              <option value="REMOTE">Remoto</option>
            </select>

            {requestMode === 'IN_PERSON' ? (
              <div className="requests-location">
                <div>
                  <label htmlFor="request-city">Cidade</label>
                  <input
                    id="request-city"
                    onChange={(event) => setRequestCity(event.target.value)}
                    required
                    value={requestCity}
                  />
                </div>
                <div>
                  <label htmlFor="request-state">Estado</label>
                  <input
                    id="request-state"
                    maxLength={80}
                    onChange={(event) => setRequestState(event.target.value)}
                    required
                    value={requestState}
                  />
                </div>
              </div>
            ) : null}

            <label htmlFor="request-date">Prazo desejado para execução</label>
            <input
              id="request-date"
              onChange={(event) => setDesiredExecutionAt(event.target.value)}
              required
              type="datetime-local"
              value={desiredExecutionAt}
            />

            <label htmlFor="request-attachments">
              Fotos ou documentos de referência (opcional)
            </label>
            <input
              key={attachments.length}
              id="request-attachments"
              className="requests-file-input"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              multiple
              onChange={(event) => {
                const selected = Array.from(event.target.files ?? []);
                if (
                  selected.length > 3 ||
                  selected.some((file) => file.size > 5 * 1024 * 1024)
                ) {
                  setError('Anexe no máximo três arquivos de até 5 MB cada.');
                  setAttachments([]);
                  event.target.value = '';
                  return;
                }
                setError('');
                setAttachments(selected);
              }}
              type="file"
            />
            {attachments.length > 0 ? (
              <ul className="requests-attachment-list">
                {attachments.map((file) => (
                  <li key={file.name}>
                    {file.name} ({(file.size / 1024 / 1024).toFixed(2)} MB)
                  </li>
                ))}
              </ul>
            ) : null}
            <p className="auth-muted">
              Até três arquivos JPG, PNG, WEBP ou PDF, com limite de 5 MB por
              arquivo. O acesso é restrito aos participantes autorizados.
            </p>
            <p className="auth-muted">
              A solicitação ficará aberta por sete dias, independentemente do
              prazo desejado para execução.
            </p>
            <button className="auth-button" disabled={busy} type="submit">
              {busy ? 'Publicando...' : 'Publicar solicitação'}
            </button>
          </form>
        </section>
      ) : (
        <section className="requests-panel">
          <h2>Filtrar oportunidades</h2>
          <div className="requests-filters">
            <label>
              Categoria
              <select
                onChange={(event) => {
                  setCategory(
                    event.target.value as ProviderServiceCategory | '',
                  );
                  setPageNumber(1);
                }}
                value={category}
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
                onChange={(event) => {
                  setMode(event.target.value as ServiceRequestMode | '');
                  setPageNumber(1);
                }}
                value={mode}
              >
                <option value="">Todas</option>
                <option value="IN_PERSON">Presencial</option>
                <option value="REMOTE">Remoto</option>
              </select>
            </label>
            <label>
              Cidade
              <input
                onChange={(event) => {
                  setCity(event.target.value);
                  setPageNumber(1);
                }}
                value={city}
              />
            </label>
            <label>
              Estado
              <input
                maxLength={80}
                onChange={(event) => {
                  setState(event.target.value);
                  setPageNumber(1);
                }}
                value={state}
              />
            </label>
          </div>
        </section>
      )}

      <section className="requests-panel">
        <div className="requests-list-heading">
          <h2>
            {isClient ? 'Histórico de solicitações' : 'Oportunidades abertas'}
          </h2>
          <span>{resultPage?.pagination.total ?? 0} registro(s)</span>
        </div>

        {listLoading ? (
          <p className="auth-muted requests-loading" role="status">
            Carregando solicitações...
          </p>
        ) : listError ? (
          <div className="auth-feedback requests-error" role="status">
            <p className="auth-muted">
              Não foi possível carregar a lista. Tente novamente.
            </p>
            <button
              className="auth-button auth-button-secondary"
              disabled={listLoading}
              onClick={() => void refresh()}
              type="button"
            >
              Tentar novamente
            </button>
          </div>
        ) : !resultPage || resultPage.items.length === 0 ? (
          <p className="auth-muted requests-empty">
            Nenhuma solicitação encontrada.
          </p>
        ) : (
          <div className="requests-list">
            {resultPage.items.map((item) => (
              <article className="request-card" key={item.id}>
                <div className="request-card-heading">
                  <h3>{item.title}</h3>
                  <span
                    className={`request-status request-status-${item.status.toLowerCase()}`}
                  >
                    {statusLabel(item.status)}
                  </span>
                </div>
                <p>{item.description}</p>
                <dl>
                  <div>
                    <dt>Categoria</dt>
                    <dd>{categoryLabel(item.category)}</dd>
                  </div>
                  <div>
                    <dt>Modalidade</dt>
                    <dd>
                      {item.mode === 'IN_PERSON' ? 'Presencial' : 'Remoto'}
                    </dd>
                  </div>
                  {item.city || item.state ? (
                    <div>
                      <dt>Local</dt>
                      <dd>
                        {[item.city, item.state].filter(Boolean).join(' - ')}
                      </dd>
                    </div>
                  ) : null}
                  <div>
                    <dt>Prazo desejado</dt>
                    <dd>{formatDate(item.desiredExecutionAt)}</dd>
                  </div>
                  <div>
                    <dt>Válida até</dt>
                    <dd>{formatDate(item.expiresAt)}</dd>
                  </div>
                </dl>
                <Link
                  className="auth-button auth-button-secondary auth-button-link"
                  href={`/requests/${item.id}`}
                >
                  Ver detalhes
                </Link>
                {isClient && item.status === 'OPEN' ? (
                  <button
                    className="auth-button auth-button-secondary"
                    disabled={busy}
                    onClick={() => void handleCancel(item)}
                    type="button"
                  >
                    Cancelar solicitação
                  </button>
                ) : null}
              </article>
            ))}
          </div>
        )}

        <div className="requests-pagination">
          <button
            className="auth-button auth-button-secondary"
            disabled={pageNumber <= 1 || busy}
            onClick={() => setPageNumber((value) => value - 1)}
            type="button"
          >
            Anterior
          </button>
          <span>
            Página {resultPage?.pagination.page ?? pageNumber} de{' '}
            {Math.max(1, resultPage?.pagination.totalPages ?? 1)}
          </span>
          <button
            className="auth-button auth-button-secondary"
            disabled={
              !resultPage ||
              pageNumber >= resultPage.pagination.totalPages ||
              busy
            }
            onClick={() => setPageNumber((value) => value + 1)}
            type="button"
          >
            Próxima
          </button>
        </div>
      </section>
    </main>
  );
}
