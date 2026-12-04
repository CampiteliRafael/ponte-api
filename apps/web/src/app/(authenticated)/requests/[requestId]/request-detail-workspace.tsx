'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '@/components/auth-provider';
import {
  acceptProposal,
  createProposal,
  listMyProposals,
  listProposalsForRequest,
  rejectProposal,
  type Proposal,
} from '@/lib/proposal-client';
import {
  getServiceRequest,
  type ServiceRequest,
} from '@/lib/service-request-client';

function formatDate(value: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(value));
}

function formatMoney(amountCents: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(amountCents / 100);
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

function localDateTime(value?: string): string {
  const date = value
    ? new Date(value)
    : new Date(Date.now() + 7 * 24 * 60 * 60_000);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

export function RequestDetailWorkspace({ requestId }: { requestId: string }) {
  const { user, loading: authLoading } = useAuth();
  const [request, setRequest] = useState<ServiceRequest | null>(null);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [ownProposal, setOwnProposal] = useState<Proposal | null>(null);
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [estimatedCompletionAt, setEstimatedCompletionAt] =
    useState(localDateTime);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const isClient = user?.role === 'CLIENT';
  const isProvider = user?.role === 'PROVIDER';

  const refresh = useCallback(async () => {
    if (!user || (!isClient && !isProvider)) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const item = await getServiceRequest(requestId);
      setRequest(item);

      if (isClient) {
        setProposals(await listProposalsForRequest(requestId));
      } else {
        const mine = await listMyProposals();
        setOwnProposal(
          mine.find((proposal) => proposal.serviceRequestId === requestId) ??
            null,
        );
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível carregar a solicitação.',
      );
    } finally {
      setLoading(false);
    }
  }, [user, isClient, isProvider, requestId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function handleCreateProposal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');

    try {
      const amountCents = Math.round(Number(amount.replace(',', '.')) * 100);
      await createProposal(requestId, {
        amountCents,
        description,
        estimatedCompletionAt: new Date(estimatedCompletionAt).toISOString(),
        notes: notes || null,
      });
      setNotice('Proposta enviada ao cliente.');
      setAmount('');
      setDescription('');
      setNotes('');
      await refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível enviar a proposta.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleDecision(
    proposalId: string,
    decision: 'accept' | 'reject',
  ) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (decision === 'accept') {
        const result = await acceptProposal(proposalId);
        setNotice(
          `Proposta aceita. A contratação foi criada e o prazo para iniciar o pagamento do sinal termina em ${formatDate(result.contract.initialPaymentDueAt)}.`,
        );
      } else {
        await rejectProposal(proposalId);
        setNotice('Proposta recusada.');
      }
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

  if (!authLoading && !user) {
    return (
      <main className="requests-page">
        <section className="requests-panel">
          <h1>Acesse sua conta</h1>
          <Link href="/login">Entrar</Link>
        </section>
      </main>
    );
  }

  if (authLoading || loading) {
    return (
      <main className="requests-page">
        <p role="status">Carregando solicitação...</p>
      </main>
    );
  }

  if (!isClient && !isProvider) {
    return (
      <main className="requests-page">
        <section className="requests-panel">
          <h1>Área indisponível</h1>
          <Link href="/requests">Voltar às solicitações</Link>
        </section>
      </main>
    );
  }

  return (
    <main className="requests-page">
      <header className="requests-header">
        <div>
          <h1>Detalhes da solicitação</h1>
        </div>
        {isProvider ? (
          <Link
            className="auth-button auth-button-secondary auth-button-link"
            href="/proposals"
          >
            Minhas propostas
          </Link>
        ) : null}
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

      {request ? (
        <>
          <section className="requests-panel">
            <div className="request-card-heading">
              <h2>{request.title}</h2>
              <span
                className={`request-status request-status-${request.status.toLowerCase()}`}
              >
                {request.status}
              </span>
            </div>
            <p>{request.description}</p>
            <dl>
              <div>
                <dt>Categoria</dt>
                <dd>{request.category}</dd>
              </div>
              <div>
                <dt>Modalidade</dt>
                <dd>
                  {request.mode === 'IN_PERSON' ? 'Presencial' : 'Remoto'}
                </dd>
              </div>
              {request.city || request.state ? (
                <div>
                  <dt>Local</dt>
                  <dd>
                    {[request.city, request.state].filter(Boolean).join(' - ')}
                  </dd>
                </div>
              ) : null}
              <div>
                <dt>Prazo desejado pelo cliente</dt>
                <dd>{formatDate(request.desiredExecutionAt)}</dd>
              </div>
              <div>
                <dt>Publicada em</dt>
                <dd>{formatDate(request.publishedAt)}</dd>
              </div>
              <div>
                <dt>Válida até</dt>
                <dd>{formatDate(request.expiresAt)}</dd>
              </div>
            </dl>
            {request.attachments.length > 0 ? (
              <div>
                <h3>Arquivos de referência</h3>
                <ul className="requests-attachment-list">
                  {request.attachments.map((attachment) => (
                    <li key={attachment.id}>
                      <a
                        href={`/api/service-requests/${request.id}/attachments/${attachment.id}`}
                      >
                        {attachment.originalName}
                      </a>
                      <span className="auth-muted">
                        {' '}
                        ({(attachment.sizeBytes / 1024 / 1024).toFixed(2)} MB)
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

          {isProvider && request.status === 'OPEN' ? (
            <section className="requests-panel">
              <h2>Enviar proposta</h2>
              {ownProposal &&
              (ownProposal.status === 'PENDING' ||
                ownProposal.status === 'ACCEPTED') ? (
                <>
                  <p>
                    Você já possui uma proposta{' '}
                    {statusLabel(ownProposal.status).toLowerCase()} para esta
                    solicitação.
                  </p>
                  {ownProposal.status === 'PENDING' ? (
                    <Link
                      className="auth-button auth-button-link"
                      href="/proposals"
                    >
                      Editar ou retirar proposta
                    </Link>
                  ) : null}
                </>
              ) : (
                <form
                  className="auth-form requests-form"
                  onSubmit={handleCreateProposal}
                >
                  <label htmlFor="proposal-amount">Valor total (R$)</label>
                  <input
                    id="proposal-amount"
                    min="0.01"
                    onChange={(event) => setAmount(event.target.value)}
                    required
                    step="0.01"
                    type="number"
                    value={amount}
                  />

                  <label htmlFor="proposal-description">
                    Descrição do serviço proposto
                  </label>
                  <textarea
                    id="proposal-description"
                    maxLength={5000}
                    onChange={(event) => setDescription(event.target.value)}
                    required
                    rows={4}
                    value={description}
                  />

                  <label htmlFor="proposal-date">
                    Prazo estimado para conclusão
                  </label>
                  <input
                    id="proposal-date"
                    onChange={(event) =>
                      setEstimatedCompletionAt(event.target.value)
                    }
                    required
                    type="datetime-local"
                    value={estimatedCompletionAt}
                  />

                  <label htmlFor="proposal-notes">Observações (opcional)</label>
                  <textarea
                    id="proposal-notes"
                    maxLength={1000}
                    onChange={(event) => setNotes(event.target.value)}
                    rows={2}
                    value={notes}
                  />

                  <button className="auth-button" disabled={busy} type="submit">
                    {busy ? 'Enviando...' : 'Enviar proposta'}
                  </button>
                </form>
              )}
            </section>
          ) : null}

          {isClient ? (
            <section className="requests-panel">
              <h2>Propostas recebidas ({proposals.length})</h2>
              {proposals.length === 0 ? (
                <p className="auth-muted">
                  Esta solicitação ainda não recebeu propostas.
                </p>
              ) : (
                <div className="requests-list">
                  {proposals.map((proposal) => (
                    <article className="request-card" key={proposal.id}>
                      <div className="request-card-heading">
                        <h3>
                          {proposal.provider?.providerProfile
                            ?.professionalName ?? proposal.provider?.fullName}
                        </h3>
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
                      <dl>
                        <div>
                          <dt>Prazo estimado</dt>
                          <dd>{formatDate(proposal.estimatedCompletionAt)}</dd>
                        </div>
                        <div>
                          <dt>Versão</dt>
                          <dd>{proposal.version}</dd>
                        </div>
                      </dl>
                      {proposal.notes ? <p>{proposal.notes}</p> : null}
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
                      {proposal.status === 'PENDING' &&
                      request.status === 'OPEN' ? (
                        <div className="home-actions">
                          <button
                            className="auth-button"
                            disabled={busy}
                            onClick={() =>
                              void handleDecision(proposal.id, 'accept')
                            }
                            type="button"
                          >
                            Aceitar proposta
                          </button>
                          <button
                            className="auth-button auth-button-secondary"
                            disabled={busy}
                            onClick={() =>
                              void handleDecision(proposal.id, 'reject')
                            }
                            type="button"
                          >
                            Recusar proposta
                          </button>
                        </div>
                      ) : null}
                    </article>
                  ))}
                </div>
              )}
            </section>
          ) : null}
        </>
      ) : (
        <section className="requests-panel">
          <h2>Solicitação não encontrada</h2>
          <p>Ela pode ter sido encerrada ou você não tem acesso a ela.</p>
          <Link href="/requests">Voltar às solicitações</Link>
        </section>
      )}
    </main>
  );
}
