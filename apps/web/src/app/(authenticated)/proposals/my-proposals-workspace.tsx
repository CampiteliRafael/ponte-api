'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '@/components/auth-provider';
import {
  listMyProposals,
  updateProposal,
  withdrawProposal,
  type Proposal,
} from '@/lib/proposal-client';

interface ProposalDraft {
  amount: string;
  description: string;
  estimatedCompletionAt: string;
  notes: string;
}

function formatMoney(amountCents: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(amountCents / 100);
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(value));
}

function requestAttachmentUrl(requestId: string, attachmentId: string): string {
  return `/api/service-requests/${requestId}/attachments/${attachmentId}`;
}

function localDateTime(value: string): string {
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function statusLabel(status: Proposal['status']): string {
  const labels: Record<Proposal['status'], string> = {
    PENDING: 'Pendente',
    ACCEPTED: 'Aceita',
    REJECTED: 'Recusada',
    WITHDRAWN: 'Retirada',
    CANCELLED: 'Cancelada',
    EXPIRED: 'Expirada',
  };
  return labels[status];
}

export function MyProposalsWorkspace() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [drafts, setDrafts] = useState<Record<string, ProposalDraft>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    if (!user || user.role !== 'PROVIDER') {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const result = await listMyProposals();
      setProposals(result);
      setDrafts((current) => {
        const next = { ...current };
        for (const proposal of result) {
          if (!next[proposal.id]) {
            next[proposal.id] = {
              amount: (proposal.amountCents / 100).toFixed(2),
              description: proposal.description,
              estimatedCompletionAt: localDateTime(
                proposal.estimatedCompletionAt,
              ),
              notes: proposal.notes ?? '',
            };
          }
        }
        return next;
      });
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível carregar suas propostas.',
      );
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    if (user.role !== 'PROVIDER') {
      router.replace('/');
      return;
    }
    void refresh();
  }, [authLoading, user, router, refresh]);

  function updateDraft(
    proposalId: string,
    field: keyof ProposalDraft,
    value: string,
  ) {
    setDrafts((current) => ({
      ...current,
      [proposalId]: {
        ...current[proposalId],
        [field]: value,
      },
    }));
  }

  async function handleUpdate(
    event: FormEvent<HTMLFormElement>,
    proposal: Proposal,
  ) {
    event.preventDefault();
    const draft = drafts[proposal.id];
    if (!draft) return;

    setBusy(true);
    setError('');
    setNotice('');
    try {
      await updateProposal(proposal.id, {
        amountCents: Math.round(Number(draft.amount.replace(',', '.')) * 100),
        description: draft.description,
        estimatedCompletionAt: new Date(
          draft.estimatedCompletionAt,
        ).toISOString(),
        notes: draft.notes || null,
      });
      setNotice('Proposta atualizada. A versão anterior foi preservada.');
      await refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível atualizar a proposta.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleWithdraw(proposal: Proposal) {
    if (!window.confirm('Deseja retirar esta proposta?')) return;

    setBusy(true);
    setError('');
    setNotice('');
    try {
      await withdrawProposal(proposal.id);
      setNotice(
        'Proposta retirada. Você poderá enviar outra enquanto a solicitação estiver aberta.',
      );
      await refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível retirar a proposta.',
      );
    } finally {
      setBusy(false);
    }
  }

  if (authLoading) {
    return (
      <main className="requests-page">
        <p role="status">Verificando sua sessão...</p>
      </main>
    );
  }

  if (!user || user.role !== 'PROVIDER') {
    return (
      <main className="requests-page">
        <p role="status">Redirecionando...</p>
      </main>
    );
  }

  if (loading) {
    return (
      <main className="requests-page">
        <p role="status">Carregando suas propostas...</p>
      </main>
    );
  }

  return (
    <main className="requests-page">
      <header className="requests-header">
        <div>
          <h1>Minhas propostas</h1>
          <p>Acompanhe e atualize as propostas enviadas.</p>
        </div>
        <div className="home-actions">
          <Link
            className="auth-button auth-button-secondary auth-button-link"
            href="/requests"
          >
            Solicitações disponíveis
          </Link>
          <Link
            className="auth-button auth-button-secondary auth-button-link"
            href="/contracts"
          >
            Minhas contratações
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

      <section className="requests-panel">
        <h2>Histórico ({proposals.length})</h2>
        {proposals.length === 0 ? (
          <p className="auth-muted">Você ainda não enviou propostas.</p>
        ) : (
          <div className="requests-list">
            {proposals.map((proposal) => {
              const draft = drafts[proposal.id];
              const canEdit =
                proposal.status === 'PENDING' &&
                proposal.serviceRequest?.status === 'OPEN';

              return (
                <article className="request-card" key={proposal.id}>
                  <div className="request-card-heading">
                    <h3>{proposal.serviceRequest?.title ?? 'Solicitação'}</h3>
                    <span
                      className={`request-status request-status-${proposal.status.toLowerCase()}`}
                    >
                      {statusLabel(proposal.status)}
                    </span>
                  </div>
                  <p>
                    <strong>{formatMoney(proposal.amountCents)}</strong>
                  </p>
                  <p>{proposal.description}</p>
                  {proposal.versions.length > 0 ? (
                    <details>
                      <summary>Histórico de versões</summary>
                      {proposal.versions.map((version) => (
                        <div key={version.versionNumber}>
                          <p>
                            Versão {version.versionNumber} ·{' '}
                            {formatMoney(version.amountCents)} ·{' '}
                            {formatDate(version.changedAt)}
                          </p>
                          <p>{version.description}</p>
                        </div>
                      ))}
                    </details>
                  ) : null}
                  {proposal.serviceRequest?.attachments.length ? (
                    <div>
                      <h4>Arquivos de referência</h4>
                      <ul className="requests-attachment-list">
                        {proposal.serviceRequest.attachments.map(
                          (attachment) => (
                            <li key={attachment.id}>
                              <a
                                href={requestAttachmentUrl(
                                  proposal.serviceRequest?.id ?? '',
                                  attachment.id,
                                )}
                              >
                                {attachment.originalName}
                              </a>
                            </li>
                          ),
                        )}
                      </ul>
                    </div>
                  ) : null}
                  <dl>
                    <div>
                      <dt>Prazo estimado</dt>
                      <dd>{formatDate(proposal.estimatedCompletionAt)}</dd>
                    </div>
                    <div>
                      <dt>Versão atual</dt>
                      <dd>{proposal.version}</dd>
                    </div>
                    <div>
                      <dt>Solicitação</dt>
                      <dd>
                        {proposal.serviceRequest?.status ?? 'Indisponível'}
                      </dd>
                    </div>
                  </dl>

                  {canEdit && draft ? (
                    <form
                      className="auth-form requests-form"
                      onSubmit={(event) => void handleUpdate(event, proposal)}
                    >
                      <h4>Editar proposta</h4>
                      <label htmlFor={`amount-${proposal.id}`}>
                        Valor total (R$)
                      </label>
                      <input
                        id={`amount-${proposal.id}`}
                        min="0.01"
                        onChange={(event) =>
                          updateDraft(proposal.id, 'amount', event.target.value)
                        }
                        required
                        step="0.01"
                        type="number"
                        value={draft.amount}
                      />
                      <label htmlFor={`description-${proposal.id}`}>
                        Descrição do serviço proposto
                      </label>
                      <textarea
                        id={`description-${proposal.id}`}
                        maxLength={5000}
                        onChange={(event) =>
                          updateDraft(
                            proposal.id,
                            'description',
                            event.target.value,
                          )
                        }
                        required
                        rows={3}
                        value={draft.description}
                      />
                      <label htmlFor={`date-${proposal.id}`}>
                        Prazo estimado para conclusão
                      </label>
                      <input
                        id={`date-${proposal.id}`}
                        onChange={(event) =>
                          updateDraft(
                            proposal.id,
                            'estimatedCompletionAt',
                            event.target.value,
                          )
                        }
                        required
                        type="datetime-local"
                        value={draft.estimatedCompletionAt}
                      />
                      <label htmlFor={`notes-${proposal.id}`}>
                        Observações (opcional)
                      </label>
                      <textarea
                        id={`notes-${proposal.id}`}
                        maxLength={1000}
                        onChange={(event) =>
                          updateDraft(proposal.id, 'notes', event.target.value)
                        }
                        rows={2}
                        value={draft.notes}
                      />
                      <div className="home-actions">
                        <button
                          className="auth-button"
                          disabled={busy}
                          type="submit"
                        >
                          Salvar alterações
                        </button>
                        <button
                          className="auth-button auth-button-secondary"
                          disabled={busy}
                          onClick={() => void handleWithdraw(proposal)}
                          type="button"
                        >
                          Retirar proposta
                        </button>
                      </div>
                    </form>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
