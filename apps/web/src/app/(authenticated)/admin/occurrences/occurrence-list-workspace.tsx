'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import {
  adminOccurrenceAction,
  listAdminOccurrences,
  listAssignableOccurrenceAdmins,
  type OccurrenceAdmin,
  type OccurrenceSummary,
} from '@/lib/occurrence-client';

export function AdminOccurrenceListWorkspace() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [items, setItems] = useState<OccurrenceSummary[]>([]);
  const [admins, setAdmins] = useState<OccurrenceAdmin[]>([]);
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [participantId, setParticipantId] = useState('');
  const [assignment, setAssignment] = useState<Record<string, string>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    if (!user || (user.role !== 'ADMIN' && user.role !== 'SUPER_ADMIN')) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [nextItems, nextAdmins] = await Promise.all([
        listAdminOccurrences({
          status: status || undefined,
          from: from || undefined,
          to: to || undefined,
          participantId: participantId || undefined,
        }),
        user.role === 'SUPER_ADMIN'
          ? listAssignableOccurrenceAdmins()
          : Promise.resolve([]),
      ]);
      setItems(nextItems);
      setAdmins(nextAdmins);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível carregar as ocorrências.',
      );
    } finally {
      setLoading(false);
    }
  }, [from, participantId, status, to, user]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    if (user.role !== 'ADMIN' && user.role !== 'SUPER_ADMIN') {
      router.replace('/');
      return;
    }
    void refresh();
  }, [authLoading, user, router, refresh]);

  async function assign(occurrenceId: string) {
    const adminId = assignment[occurrenceId];
    const reason = reasons[occurrenceId]?.trim();
    if (!adminId || !reason) {
      setError('Selecione um administrador e informe a justificativa.');
      return;
    }
    setBusyId(occurrenceId);
    setError('');
    setNotice('');
    try {
      await adminOccurrenceAction(
        occurrenceId,
        'assignment',
        { adminId, reason },
        'PATCH',
      );
      setNotice('Atribuição administrativa registrada.');
      await refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível atribuir a ocorrência.',
      );
    } finally {
      setBusyId('');
    }
  }

  if (authLoading || loading) {
    return (
      <main className="requests-page">
        <p role="status">Carregando painel administrativo...</p>
      </main>
    );
  }
  if (!user || (user.role !== 'ADMIN' && user.role !== 'SUPER_ADMIN')) {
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
          <h1>Painel de ocorrências</h1>
          <p>Consulte prazos, atribua responsáveis e acompanhe decisões.</p>
        </div>
        <Link
          className="auth-button auth-button-secondary auth-button-link"
          href="/"
        >
          Início
        </Link>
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
      <section className="requests-panel">
        <div className="auth-form">
          <label>
            Filtrar por estado
            <select
              onChange={(event) => setStatus(event.target.value)}
              value={status}
            >
              <option value="">Todos</option>
              <option value="OPEN">Aberta</option>
              <option value="UNDER_REVIEW">Em análise</option>
              <option value="DECISION_ISSUED">Decisão publicada</option>
              <option value="REVIEW_PENDING">Revisão pendente</option>
              <option value="CLOSED">Encerrada</option>
            </select>
          </label>
          <label>
            Abertas a partir de
            <input
              onChange={(event) => setFrom(event.target.value)}
              type="date"
              value={from}
            />
          </label>
          <label>
            Abertas até
            <input
              onChange={(event) => setTo(event.target.value)}
              type="date"
              value={to}
            />
          </label>
          <label>
            ID da parte envolvida
            <input
              onChange={(event) => setParticipantId(event.target.value)}
              value={participantId}
            />
          </label>
        </div>
        <h2>Ocorrências ({items.length})</h2>
        {items.length === 0 ? (
          <p className="auth-muted">Nenhuma ocorrência encontrada.</p>
        ) : (
          <div className="requests-list">
            {items.map((item) => (
              <article className="request-card" key={item.id}>
                <div className="request-card-heading">
                  <h3>{item.reason}</h3>
                  <span className="request-status">{item.status}</span>
                </div>
                <p>{item.contract.serviceRequest.title}</p>
                <p>
                  Cliente: {item.contract.client?.fullName ?? '—'} · Prestador:{' '}
                  {item.contract.provider?.fullName ?? '—'}
                </p>
                <p>Responsável: {item.assignedAdminId ?? 'Sem atribuição'}</p>
                <Link href={`/occurrences/${item.id}`}>Abrir detalhes</Link>
                {user.role === 'SUPER_ADMIN' ? (
                  <div className="auth-form">
                    <label>
                      Administrador responsável
                      <select
                        onChange={(event) =>
                          setAssignment((current) => ({
                            ...current,
                            [item.id]: event.target.value,
                          }))
                        }
                        value={
                          assignment[item.id] ?? item.assignedAdminId ?? ''
                        }
                      >
                        <option value="">Selecione</option>
                        {admins.map((admin) => (
                          <option key={admin.id} value={admin.id}>
                            {admin.fullName} ({admin.role})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Justificativa de atribuição
                      <input
                        onChange={(event) =>
                          setReasons((current) => ({
                            ...current,
                            [item.id]: event.target.value,
                          }))
                        }
                        value={reasons[item.id] ?? ''}
                      />
                    </label>
                    <button
                      className="auth-button"
                      disabled={busyId === item.id}
                      onClick={() => void assign(item.id)}
                      type="button"
                    >
                      {busyId === item.id ? 'Salvando...' : 'Atribuir'}
                    </button>
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
