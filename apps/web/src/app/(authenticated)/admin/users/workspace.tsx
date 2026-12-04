'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth-provider';
import {
  searchAdminUsers,
  updateUserBlock,
  type AdminUserRecord,
} from '@/lib/admin-user-client';
import {
  listAdministrativeAudits,
  type AdministrativeAuditEntry,
} from '@/lib/admin-account-client';
import {
  decideBlockReview,
  listPendingBlockReviews,
  type AccountBlockReviewDecision,
  type PendingBlockReview,
} from '@/lib/account-block-review-client';

export function AdminUsersWorkspace() {
  const { user, loading } = useAuth();
  const [accounts, setAccounts] = useState<AdminUserRecord[]>([]);
  const [audits, setAudits] = useState<AdministrativeAuditEntry[]>([]);
  const [reviews, setReviews] = useState<PendingBlockReview[]>([]);
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [role, setRole] = useState<'' | 'CLIENT' | 'PROVIDER'>('');
  const [reason, setReason] = useState('');
  const [reviewReason, setReviewReason] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (
      loading ||
      !user ||
      (user.role !== 'ADMIN' && user.role !== 'SUPER_ADMIN')
    ) {
      return;
    }
    let active = true;
    setPending(true);
    setError('');
    void searchAdminUsers(search, role)
      .then((result) => {
        if (active) setAccounts(result);
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : 'Não foi possível consultar os usuários.',
          );
        }
      })
      .finally(() => {
        if (active) setPending(false);
      });
    return () => {
      active = false;
    };
  }, [loading, role, search, user]);

  useEffect(() => {
    if (
      loading ||
      !user ||
      (user.role !== 'ADMIN' && user.role !== 'SUPER_ADMIN')
    ) {
      return;
    }
    let active = true;
    void listPendingBlockReviews()
      .then((result) => {
        if (active) setReviews(result);
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : 'Não foi possível carregar os pedidos de revisão.',
          );
        }
      });
    return () => {
      active = false;
    };
  }, [loading, user]);

  useEffect(() => {
    if (
      loading ||
      !user ||
      (user.role !== 'ADMIN' && user.role !== 'SUPER_ADMIN')
    ) {
      return;
    }
    let active = true;
    void listAdministrativeAudits()
      .then((result) => {
        if (active) setAudits(result);
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : 'Não foi possível carregar a auditoria.',
          );
        }
      });
    return () => {
      active = false;
    };
  }, [loading, user]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearch(searchInput.trim());
  }

  async function handleBlockChange(account: AdminUserRecord) {
    const blocked = account.status !== 'ADMIN_BLOCKED';
    if (!reason.trim()) {
      setError('Informe o motivo da alteração.');
      return;
    }
    if (
      blocked &&
      !window.confirm(`Bloquear a conta de ${account.fullName}?`)
    ) {
      return;
    }
    setPending(true);
    setError('');
    setNotice('');
    try {
      const result = await updateUserBlock(account.id, blocked, reason);
      setAccounts((current) =>
        current.map((entry) =>
          entry.id === account.id ? { ...entry, status: result.status } : entry,
        ),
      );
      setReason('');
      setNotice(
        blocked
          ? `Conta bloqueada. Sessões encerradas: ${result.revokedSessions}.`
          : 'Conta reativada.',
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível alterar o status da conta.',
      );
    } finally {
      setPending(false);
    }
  }

  async function handleReviewDecision(
    review: PendingBlockReview,
    decision: AccountBlockReviewDecision,
  ) {
    if (!reviewReason.trim()) {
      setError('Informe a justificativa da decisão da revisão.');
      return;
    }
    setPending(true);
    setError('');
    setNotice('');
    try {
      await decideBlockReview(review.id, decision, reviewReason);
      setReviews((current) =>
        current.filter((entry) => entry.id !== review.id),
      );
      if (decision === 'REVOKE_BLOCK') {
        setAccounts((current) =>
          current.map((entry) =>
            entry.id === review.user.id
              ? { ...entry, status: 'ACTIVE' }
              : entry,
          ),
        );
      }
      setReviewReason('');
      setNotice('Decisão da revisão registrada.');
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível concluir a revisão.',
      );
    } finally {
      setPending(false);
    }
  }

  if (loading) {
    return <main className="home-private">Verificando sua sessão...</main>;
  }
  if (!user || (user.role !== 'ADMIN' && user.role !== 'SUPER_ADMIN')) {
    return (
      <main className="home-private">
        <h1>Acesso restrito</h1>
        <Link href="/">Voltar ao início</Link>
      </main>
    );
  }

  return (
    <main className="home-private">
      <section className="private-welcome">
        <span className="eyebrow">Governança</span>
        <h1>Consulta de usuários</h1>
        <p>Pesquise clientes e prestadores por nome, e-mail ou papel.</p>
      </section>
      <form onSubmit={handleSubmit}>
        <label htmlFor="user-search">Nome ou e-mail</label>
        <input
          id="user-search"
          maxLength={100}
          onChange={(event) => setSearchInput(event.target.value)}
          value={searchInput}
        />
        <label htmlFor="user-role">Papel</label>
        <select
          id="user-role"
          onChange={(event) => {
            const value = event.target.value;
            setRole(value === 'CLIENT' || value === 'PROVIDER' ? value : '');
          }}
          value={role}
        >
          <option value="">Todos</option>
          <option value="CLIENT">Cliente</option>
          <option value="PROVIDER">Prestador</option>
        </select>
        <button disabled={pending} type="submit">
          Pesquisar
        </button>
      </form>
      <label htmlFor="user-action-reason">
        Motivo para bloqueio/reativação
      </label>
      <textarea
        id="user-action-reason"
        maxLength={1000}
        onChange={(event) => setReason(event.target.value)}
        value={reason}
      />
      {error ? <p role="alert">{error}</p> : null}
      {notice ? <p role="status">{notice}</p> : null}
      {pending ? <p role="status">Pesquisando...</p> : null}
      {!pending && accounts.length === 0 ? (
        <p>Nenhum usuário encontrado.</p>
      ) : (
        <ul>
          {accounts.map((account) => (
            <li key={account.id}>
              <strong>{account.fullName}</strong> — {account.email} —{' '}
              {account.role} — {account.status}
              {account.providerProfile ? (
                <span>
                  {' '}
                  — {account.providerProfile.professionalName}
                  {account.providerProfile.city
                    ? `, ${account.providerProfile.city}`
                    : ''}
                  {account.providerProfile.state
                    ? `/${account.providerProfile.state}`
                    : ''}
                  {account.providerProfile.isActive
                    ? ' (perfil ativo)'
                    : ' (perfil inativo)'}
                </span>
              ) : null}
              {account.status !== 'DEACTIVATED' ? (
                <button
                  disabled={pending}
                  onClick={() => void handleBlockChange(account)}
                  type="button"
                >
                  {account.status === 'ADMIN_BLOCKED' ? 'Reativar' : 'Bloquear'}
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <section aria-labelledby="block-reviews-heading">
        <h2 id="block-reviews-heading">Pedidos de revisão de bloqueio</h2>
        <label htmlFor="block-review-decision-reason">
          Justificativa da decisão
        </label>
        <textarea
          id="block-review-decision-reason"
          maxLength={950}
          onChange={(event) => setReviewReason(event.target.value)}
          value={reviewReason}
        />
        {reviews.length === 0 ? (
          <p>Nenhum pedido pendente.</p>
        ) : (
          <ul>
            {reviews.map((review) => (
              <li key={review.id}>
                <strong>{review.user.fullName}</strong> — {review.user.email} —{' '}
                {review.user.role}
                <p>{review.requestReason}</p>
                <button
                  disabled={pending}
                  onClick={() =>
                    void handleReviewDecision(review, 'MAINTAIN_BLOCK')
                  }
                  type="button"
                >
                  Manter bloqueio
                </button>
                <button
                  disabled={pending}
                  onClick={() =>
                    void handleReviewDecision(review, 'MODIFY_BLOCK')
                  }
                  type="button"
                >
                  Alterar justificativa
                </button>
                <button
                  disabled={pending}
                  onClick={() =>
                    void handleReviewDecision(review, 'REVOKE_BLOCK')
                  }
                  type="button"
                >
                  Revogar bloqueio
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="account-audit-heading">
        <h2 id="account-audit-heading">Auditoria administrativa</h2>
        {audits.length === 0 ? (
          <p>Nenhuma ação administrativa registrada.</p>
        ) : (
          <ul>
            {audits.map((entry) => (
              <li key={entry.id}>
                {new Date(entry.createdAt).toLocaleString('pt-BR')} —{' '}
                {entry.actor.fullName}: {entry.action} — {entry.target.fullName}{' '}
                ({entry.target.email}) — {entry.reason}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
