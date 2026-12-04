'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import {
  addOccurrenceMessage,
  adminOccurrenceAction,
  getOccurrence,
  listAssignableOccurrenceAdmins,
  requestOccurrenceReview,
  type OccurrenceAdmin,
  type OccurrenceDetails,
} from '@/lib/occurrence-client';

function formatDate(value: string | null) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(value));
}

export function OccurrenceDetailWorkspace({
  occurrenceId,
}: {
  occurrenceId: string;
}) {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [occurrence, setOccurrence] = useState<OccurrenceDetails | null>(null);
  const [admins, setAdmins] = useState<OccurrenceAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [message, setMessage] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [justification, setJustification] = useState('');
  const [result, setResult] = useState('INCONCLUSIVE');
  const [findingAgainst, setFindingAgainst] = useState('NONE');
  const [assignmentId, setAssignmentId] = useState('');
  const [reason, setReason] = useState('');
  const [clarificationTarget, setClarificationTarget] = useState('');
  const [clarification, setClarification] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const detail = await getOccurrence(occurrenceId);
      setOccurrence(detail);
      if (user?.role === 'SUPER_ADMIN') {
        setAdmins(await listAssignableOccurrenceAdmins());
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível carregar a ocorrência.',
      );
    } finally {
      setLoading(false);
    }
  }, [occurrenceId, user]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    void refresh();
  }, [authLoading, user, router, refresh]);

  async function runAction(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
      setNotice(success);
      setJustification('');
      setReason('');
      setMessage('');
      setFiles([]);
      await refresh();
    } catch (cause) {
      const message =
        cause instanceof Error
          ? cause.message
          : 'Não foi possível concluir a operação.';
      await refresh();
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  function chooseFiles(selected: FileList | null) {
    const next = Array.from(selected ?? []);
    const valid =
      next.length <= 3 &&
      next.every((file) => file.size > 0 && file.size <= 5 * 1024 * 1024) &&
      next.reduce((sum, file) => sum + file.size, 0) <= 15 * 1024 * 1024;
    if (!valid) {
      setFiles([]);
      setError('Use até 3 arquivos, com no máximo 5 MB cada e 15 MB no total.');
      return;
    }
    setError('');
    setFiles(next);
  }

  if (authLoading || loading) {
    return (
      <main className="requests-page">
        <p role="status">Carregando histórico da ocorrência...</p>
      </main>
    );
  }
  if (!user || !occurrence) {
    return (
      <main className="requests-page">
        <p className="auth-error" role="alert">
          {error || 'Ocorrência não encontrada.'}
        </p>
        <Link href="/occurrences">Voltar às ocorrências</Link>
      </main>
    );
  }

  const isAdmin = user.role === 'ADMIN' || user.role === 'SUPER_ADMIN';
  const isSuperAdmin = user.role === 'SUPER_ADMIN';
  const isParticipant =
    user.id === occurrence.contract.clientId ||
    user.id === occurrence.contract.providerId;
  const assignedToMe = occurrence.assignedAdminId === user.id;
  const canMessage = isParticipant && occurrence.status !== 'CLOSED';
  const canReview =
    isParticipant &&
    occurrence.status === 'DECISION_ISSUED' &&
    !occurrence.reviewRequestedAt &&
    !occurrence.reviewUsed &&
    !!occurrence.reviewDueAt &&
    new Date(occurrence.reviewDueAt).getTime() >= Date.now();

  return (
    <main className="requests-page">
      <header className="requests-header">
        <div>
          <h1>{occurrence.reason}</h1>
          <p>{occurrence.contract.serviceRequest.title}</p>
        </div>
        <Link
          className="auth-button auth-button-secondary auth-button-link"
          href={isAdmin ? '/admin/occurrences' : '/occurrences'}
        >
          Voltar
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
      {isAdmin ? (
        <section className="requests-panel">
          <label>
            Justificativa da ação administrativa
            <input
              onChange={(event) => setReason(event.target.value)}
              value={reason}
            />
          </label>
        </section>
      ) : null}

      <section className="requests-panel">
        <h2>Resumo e prazos</h2>
        <dl>
          <div>
            <dt>Estado</dt>
            <dd>{occurrence.status}</dd>
          </div>
          <div>
            <dt>Aberta em</dt>
            <dd>{formatDate(occurrence.openedAt)}</dd>
          </div>
          <div>
            <dt>Prazo de resposta</dt>
            <dd>{formatDate(occurrence.partyResponseDueAt)}</dd>
          </div>
          <div>
            <dt>Administrador responsável</dt>
            <dd>{occurrence.assignedAdminId ?? 'Aguardando atribuição'}</dd>
          </div>
          {occurrence.analysisDueAt ? (
            <div>
              <dt>Prazo de análise</dt>
              <dd>{formatDate(occurrence.analysisDueAt)}</dd>
            </div>
          ) : null}
          {occurrence.reviewDueAt ? (
            <div>
              <dt>Prazo de revisão</dt>
              <dd>{formatDate(occurrence.reviewDueAt)}</dd>
            </div>
          ) : null}
        </dl>
        <p>{occurrence.description}</p>
        {occurrence.contract.cancellationRequests.length > 0 ? (
          <section>
            <h3>Cancelamentos e estornos da contratação</h3>
            {occurrence.contract.cancellationRequests.map((cancellation) => (
              <article className="request-card" key={cancellation.id}>
                <p>
                  {cancellation.kind} · {cancellation.status}
                </p>
                <p>
                  Reembolso solicitado:{' '}
                  {(cancellation.refundCents / 100).toLocaleString('pt-BR', {
                    style: 'currency',
                    currency: 'BRL',
                  })}
                </p>
                {cancellation.refunds.map((refund) => (
                  <p key={refund.id}>
                    Estorno:{' '}
                    {(refund.amountCents / 100).toLocaleString('pt-BR', {
                      style: 'currency',
                      currency: 'BRL',
                    })}{' '}
                    · {refund.status}
                    {refund.simulated
                      ? ' · Staging simulado; sem movimentação financeira real'
                      : ''}
                  </p>
                ))}
              </article>
            ))}
          </section>
        ) : null}
      </section>

      <section className="requests-panel">
        <h2>Mensagens e evidências</h2>
        {occurrence.messages.map((item) => (
          <article className="request-card" key={item.id}>
            <div className="request-card-heading">
              <strong>{item.author.fullName}</strong>
              <span>{formatDate(item.createdAt)}</span>
            </div>
            <p>{item.body}</p>
            {item.attachments.map((attachment) => (
              <p key={attachment.id}>
                {attachment.restricted && !isAdmin ? (
                  <span>{attachment.originalName} (acesso restrito)</span>
                ) : (
                  <a
                    href={`/api/occurrences/${encodeURIComponent(occurrence.id)}/attachments/${encodeURIComponent(attachment.id)}`}
                  >
                    {attachment.originalName} (
                    {Math.ceil(attachment.sizeBytes / 1024)} KB)
                  </a>
                )}
                {isAdmin && !attachment.restricted ? (
                  <button
                    className="auth-button auth-button-secondary"
                    disabled={busy}
                    onClick={() =>
                      void runAction(
                        () =>
                          adminOccurrenceAction(occurrence.id, 'moderation', {
                            contentId: attachment.id,
                            contentType: 'attachment',
                            reason,
                          }),
                        'A evidência foi restringida e preservada para auditoria.',
                      )
                    }
                    type="button"
                  >
                    Restringir anexo
                  </button>
                ) : null}
              </p>
            ))}
            {isAdmin && !item.restrictedAt ? (
              <button
                className="auth-button auth-button-secondary"
                disabled={busy || !reason.trim()}
                onClick={() =>
                  void runAction(
                    () =>
                      adminOccurrenceAction(occurrence.id, 'moderation', {
                        contentId: item.id,
                        contentType: 'message',
                        reason,
                      }),
                    'A mensagem foi restringida e preservada para auditoria.',
                  )
                }
                type="button"
              >
                Restringir mensagem
              </button>
            ) : null}
          </article>
        ))}
        {canMessage ? (
          <form
            className="auth-form"
            onSubmit={(event) => {
              event.preventDefault();
              void runAction(
                () => addOccurrenceMessage(occurrence.id, message, files),
                'Mensagem registrada no histórico.',
              );
            }}
          >
            <label>
              Nova mensagem
              <textarea
                maxLength={5000}
                onChange={(event) => setMessage(event.target.value)}
                required
                rows={4}
                value={message}
              />
            </label>
            <label>
              Evidências (JPG, PNG, WEBP ou PDF)
              <input
                accept="image/jpeg,image/png,image/webp,application/pdf"
                multiple
                onChange={(event) => chooseFiles(event.target.files)}
                type="file"
              />
            </label>
            <button className="auth-button" disabled={busy} type="submit">
              Enviar mensagem
            </button>
          </form>
        ) : null}
      </section>

      {occurrence.decisions.length > 0 ? (
        <section className="requests-panel">
          <h2>Decisões administrativas</h2>
          {occurrence.decisions.map((decision) => (
            <article className="request-card" key={decision.id}>
              <div className="request-card-heading">
                <strong>
                  {decision.kind}: {decision.result}
                </strong>
                <span>{formatDate(decision.decidedAt)}</span>
              </div>
              <p>Responsabilidade atribuída: {decision.findingAgainst}</p>
              <p>{decision.justification}</p>
              <p>Administrador: {decision.admin.fullName}</p>
            </article>
          ))}
          {canReview ? (
            <form
              className="auth-form"
              onSubmit={(event) => {
                event.preventDefault();
                void runAction(
                  () => requestOccurrenceReview(occurrence.id, justification),
                  'Solicitação de revisão registrada.',
                );
              }}
            >
              <label>
                Justificativa para revisão
                <textarea
                  maxLength={5000}
                  onChange={(event) => setJustification(event.target.value)}
                  required
                  value={justification}
                />
              </label>
              <button className="auth-button" disabled={busy} type="submit">
                Solicitar revisão
              </button>
            </form>
          ) : null}
        </section>
      ) : null}

      {isAdmin ? (
        <section className="requests-panel">
          <h2>Ferramentas administrativas</h2>
          {occurrence.auditEvents?.length ? (
            <details>
              <summary>
                Histórico de auditoria ({occurrence.auditEvents.length})
              </summary>
              <ol>
                {occurrence.auditEvents.map((event) => (
                  <li key={event.id}>
                    {formatDate(event.occurredAt)} · {event.action} ·{' '}
                    {event.actor?.fullName ?? event.actorKind}
                    {event.reason ? ` · ${event.reason}` : ''}
                  </li>
                ))}
              </ol>
            </details>
          ) : null}
          {occurrence.status === 'CLOSED' && (assignedToMe || isSuperAdmin) ? (
            <button
              className="auth-button auth-button-secondary"
              disabled={busy || !reason.trim()}
              onClick={() =>
                void runAction(
                  () =>
                    adminOccurrenceAction(occurrence.id, 'reopen', { reason }),
                  'Ocorrência reaberta mediante justificativa.',
                )
              }
              type="button"
            >
              Reabrir ocorrência
            </button>
          ) : null}
          {occurrence.status === 'UNDER_REVIEW' &&
          occurrence.decisions.length > 0 &&
          (assignedToMe || isSuperAdmin) ? (
            <button
              className="auth-button auth-button-secondary"
              disabled={busy || !reason.trim()}
              onClick={() =>
                void runAction(
                  () =>
                    adminOccurrenceAction(occurrence.id, 'close', { reason }),
                  'Ocorrência encerrada administrativamente.',
                )
              }
              type="button"
            >
              Encerrar ocorrência reaberta
            </button>
          ) : null}
          {isSuperAdmin && occurrence.recusals?.length ? (
            <section>
              <h3>Impedimentos declarados</h3>
              {occurrence.recusals.map((recusal) => (
                <article className="request-card" key={recusal.id}>
                  <p>
                    {recusal.admin.fullName}: {recusal.reason}
                  </p>
                  <p>Estado: {recusal.resolution ?? 'Aguardando avaliação'}</p>
                  {!recusal.resolvedAt ? (
                    <div className="contracts-actions">
                      <button
                        className="auth-button"
                        disabled={busy || !reason.trim()}
                        onClick={() =>
                          void runAction(
                            () =>
                              adminOccurrenceAction(
                                occurrence.id,
                                `recusal/${encodeURIComponent(recusal.adminId)}/resolve`,
                                { approved: true, reason },
                              ),
                            'Impedimento aprovado e atribuição liberada para substituição.',
                          )
                        }
                        type="button"
                      >
                        Aprovar impedimento
                      </button>
                      <button
                        className="auth-button auth-button-secondary"
                        disabled={busy || !reason.trim()}
                        onClick={() =>
                          void runAction(
                            () =>
                              adminOccurrenceAction(
                                occurrence.id,
                                `recusal/${encodeURIComponent(recusal.adminId)}/resolve`,
                                { approved: false, reason },
                              ),
                            'Impedimento recusado com justificativa registrada.',
                          )
                        }
                        type="button"
                      >
                        Recusar impedimento
                      </button>
                    </div>
                  ) : null}
                </article>
              ))}
            </section>
          ) : null}
          {isSuperAdmin ? (
            <form
              className="auth-form"
              onSubmit={(event) => {
                event.preventDefault();
                void runAction(
                  () =>
                    adminOccurrenceAction(
                      occurrence.id,
                      'assignment',
                      { adminId: assignmentId, reason },
                      'PATCH',
                    ),
                  'Atribuição registrada.',
                );
              }}
            >
              <label>
                ID do administrador ativo
                <select
                  onChange={(event) => setAssignmentId(event.target.value)}
                  required
                  value={assignmentId}
                >
                  <option value="">Selecione</option>
                  {admins.map((admin) => (
                    <option key={admin.id} value={admin.id}>
                      {admin.fullName} ({admin.role})
                    </option>
                  ))}
                </select>
              </label>
              <button className="auth-button" disabled={busy} type="submit">
                Atribuir / reatribuir
              </button>
            </form>
          ) : null}
          {assignedToMe &&
          occurrence.status === 'UNDER_REVIEW' &&
          !occurrence.analysisStartedAt ? (
            <button
              className="auth-button"
              disabled={busy}
              onClick={() =>
                void runAction(
                  () => adminOccurrenceAction(occurrence.id, 'start'),
                  'Início da análise registrado.',
                )
              }
              type="button"
            >
              Iniciar análise
            </button>
          ) : null}
          {assignedToMe &&
          occurrence.status === 'UNDER_REVIEW' &&
          occurrence.analysisStartedAt ? (
            <>
              {!occurrence.extensionUsed ? (
                <form
                  className="auth-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void runAction(
                      () =>
                        adminOccurrenceAction(occurrence.id, 'extend', {
                          days: 5,
                          reason,
                        }),
                      'Prorrogação única de até cinco dias registrada.',
                    );
                  }}
                >
                  <label>
                    Justificativa da prorrogação
                    <input
                      onChange={(event) => setReason(event.target.value)}
                      required
                      value={reason}
                    />
                  </label>
                  <button
                    className="auth-button auth-button-secondary"
                    disabled={busy}
                    type="submit"
                  >
                    Prorrogar por até 5 dias
                  </button>
                </form>
              ) : null}
              <form
                className="auth-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  void runAction(
                    () =>
                      adminOccurrenceAction(occurrence.id, 'decision', {
                        kind: 'INITIAL',
                        result,
                        findingAgainst,
                        justification,
                      }),
                    'Decisão inicial registrada e comunicada às partes.',
                  );
                }}
              >
                <label>
                  Resultado
                  <select
                    onChange={(event) => setResult(event.target.value)}
                    value={result}
                  >
                    <option value="PROCEDENT">Procedente</option>
                    <option value="PARTIALLY_PROCEDENT">
                      Parcialmente procedente
                    </option>
                    <option value="UNFOUNDED">Improcedente</option>
                    <option value="INCONCLUSIVE">Inconclusivo</option>
                  </select>
                </label>
                <label>
                  Responsabilidade
                  <select
                    onChange={(event) => setFindingAgainst(event.target.value)}
                    value={findingAgainst}
                  >
                    <option value="NONE">Nenhuma definida</option>
                    <option value="CLIENT">Cliente</option>
                    <option value="PROVIDER">Prestador</option>
                  </select>
                </label>
                <label>
                  Justificativa
                  <textarea
                    maxLength={5000}
                    onChange={(event) => setJustification(event.target.value)}
                    required
                    value={justification}
                  />
                </label>
                <button className="auth-button" disabled={busy} type="submit">
                  Registrar decisão
                </button>
              </form>
            </>
          ) : null}
          {assignedToMe && occurrence.status === 'REVIEW_PENDING' ? (
            <form
              className="auth-form"
              onSubmit={(event) => {
                event.preventDefault();
                void runAction(
                  () =>
                    adminOccurrenceAction(occurrence.id, 'decision', {
                      kind: 'REVIEW',
                      result,
                      findingAgainst,
                      justification,
                    }),
                  'Decisão final da revisão registrada.',
                );
              }}
            >
              <h3>Revisão por administrador diferente</h3>
              <label>
                Resultado
                <select
                  onChange={(event) => setResult(event.target.value)}
                  value={result}
                >
                  <option value="PROCEDENT">Procedente</option>
                  <option value="PARTIALLY_PROCEDENT">
                    Parcialmente procedente
                  </option>
                  <option value="UNFOUNDED">Improcedente</option>
                  <option value="INCONCLUSIVE">Inconclusivo</option>
                </select>
              </label>
              <label>
                Responsabilidade
                <select
                  onChange={(event) => setFindingAgainst(event.target.value)}
                  value={findingAgainst}
                >
                  <option value="NONE">Nenhuma definida</option>
                  <option value="CLIENT">Cliente</option>
                  <option value="PROVIDER">Prestador</option>
                </select>
              </label>
              <label>
                Justificativa
                <textarea
                  onChange={(event) => setJustification(event.target.value)}
                  required
                  value={justification}
                />
              </label>
              <button className="auth-button" disabled={busy} type="submit">
                Registrar decisão de revisão
              </button>
            </form>
          ) : null}
          {assignedToMe && occurrence.status !== 'CLOSED' ? (
            <form
              className="auth-form"
              onSubmit={(event) => {
                event.preventDefault();
                void runAction(
                  () =>
                    adminOccurrenceAction(occurrence.id, 'clarifications', {
                      targetUserId: clarificationTarget,
                      body: clarification,
                    }),
                  'Pedido de esclarecimento registrado.',
                );
              }}
            >
              <h3>Solicitar esclarecimento</h3>
              <label>
                Destinatário
                <select
                  onChange={(event) =>
                    setClarificationTarget(event.target.value)
                  }
                  required
                  value={clarificationTarget}
                >
                  <option value="">Selecione</option>
                  <option value={occurrence.contract.clientId}>Cliente</option>
                  <option value={occurrence.contract.providerId}>
                    Prestador
                  </option>
                </select>
              </label>
              <label>
                Pedido
                <textarea
                  onChange={(event) => setClarification(event.target.value)}
                  required
                  value={clarification}
                />
              </label>
              <button
                className="auth-button auth-button-secondary"
                disabled={busy}
                type="submit"
              >
                Solicitar esclarecimento
              </button>
            </form>
          ) : null}
          {isAdmin ? (
            <form
              className="auth-form"
              onSubmit={(event) => {
                event.preventDefault();
                void runAction(
                  () =>
                    adminOccurrenceAction(occurrence.id, 'recusal', { reason }),
                  'Declaração de impedimento encaminhada ao SUPER_ADMIN.',
                );
              }}
            >
              <label>
                Declarar impedimento
                <input
                  onChange={(event) => setReason(event.target.value)}
                  required
                  value={reason}
                />
              </label>
              <button
                className="auth-button auth-button-secondary"
                disabled={busy}
                type="submit"
              >
                Declarar impedimento
              </button>
            </form>
          ) : null}
        </section>
      ) : null}
    </main>
  );
}
