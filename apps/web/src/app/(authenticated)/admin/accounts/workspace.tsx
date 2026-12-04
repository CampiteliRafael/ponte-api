'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth-provider';
import {
  createAdministrator,
  listAdministrativeAudits,
  listAdministrators,
  setAdministratorActive,
  updateAdministrator,
  type AdministrativeAuditEntry,
  type AdministratorAccount,
} from '@/lib/admin-account-client';

export function AdministratorAccountsWorkspace() {
  const { user, loading } = useAuth();
  const [accounts, setAccounts] = useState<AdministratorAccount[]>([]);
  const [audits, setAudits] = useState<AdministrativeAuditEntry[]>([]);
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [reason, setReason] = useState('');
  const [actionReason, setActionReason] = useState('');
  const [temporaryPassword, setTemporaryPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState(false);

  const refreshAccounts = useCallback(
    async (term = search) => {
      setPending(true);
      setError('');
      try {
        const [administratorList, auditList] = await Promise.all([
          listAdministrators(term),
          listAdministrativeAudits(),
        ]);
        setAccounts(administratorList);
        setAudits(auditList);
      } catch (cause) {
        setError(
          cause instanceof Error
            ? cause.message
            : 'Não foi possível carregar as contas administrativas.',
        );
      } finally {
        setPending(false);
      }
    },
    [search],
  );

  useEffect(() => {
    if (!loading && user?.role === 'SUPER_ADMIN') {
      void refreshAccounts();
    }
  }, [loading, refreshAccounts, user]);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError('');
    setNotice('');
    setTemporaryPassword('');
    try {
      const result = await createAdministrator({ fullName, email, reason });
      setTemporaryPassword(result.temporaryPassword);
      setNotice(`Conta criada para ${result.user.email}.`);
      setFullName('');
      setEmail('');
      setReason('');
      await refreshAccounts();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível criar a conta administrativa.',
      );
    } finally {
      setPending(false);
    }
  }

  async function handleStatusChange(account: AdministratorAccount) {
    const active = account.status !== 'ACTIVE';
    if (!actionReason.trim()) {
      setError('Informe o motivo da alteração de status.');
      return;
    }
    if (
      !active &&
      !window.confirm(`Desativar a conta de ${account.fullName}?`)
    ) {
      return;
    }
    setPending(true);
    setError('');
    setNotice('');
    try {
      await setAdministratorActive(account.id, active, actionReason);
      setActionReason('');
      setNotice(active ? 'Conta reativada.' : 'Conta desativada.');
      await refreshAccounts();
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

  if (loading) {
    return (
      <main className="home-private">
        <p role="status">Verificando sua sessão...</p>
      </main>
    );
  }
  if (!user || user.role !== 'SUPER_ADMIN') {
    return (
      <main className="home-private">
        <h1>Acesso restrito</h1>
        <p>
          Somente o superadministrador pode gerenciar contas administrativas.
        </p>
        <Link href="/">Voltar ao início</Link>
      </main>
    );
  }

  return (
    <main className="home-private">
      <section className="private-welcome">
        <span className="eyebrow">Governança</span>
        <h1>Contas administrativas</h1>
        <p>
          Crie e pesquise contas ADMIN e controle sua ativação. Toda ação é
          registrada na auditoria administrativa.
        </p>
      </section>

      <section className="auth-card" aria-labelledby="create-admin-heading">
        <h2 id="create-admin-heading">Provisionar administrador</h2>
        <form className="auth-form" onSubmit={handleCreate}>
          <label htmlFor="admin-name">Nome completo</label>
          <input
            autoComplete="name"
            id="admin-name"
            maxLength={200}
            onChange={(event) => setFullName(event.target.value)}
            required
            value={fullName}
          />
          <label htmlFor="admin-email">E-mail</label>
          <input
            autoComplete="email"
            id="admin-email"
            onChange={(event) => setEmail(event.target.value)}
            required
            type="email"
            value={email}
          />
          <label htmlFor="admin-reason">Motivo do provisionamento</label>
          <textarea
            id="admin-reason"
            maxLength={1000}
            onChange={(event) => setReason(event.target.value)}
            required
            value={reason}
          />
          <button className="auth-button" disabled={pending} type="submit">
            {pending ? 'Processando...' : 'Criar conta ADMIN'}
          </button>
        </form>
        {temporaryPassword ? (
          <div role="status">
            <p>
              Senha temporária — copie e entregue ao administrador por um canal
              seguro. Ela não será exibida novamente.
            </p>
            <code>{temporaryPassword}</code>
          </div>
        ) : null}
      </section>

      <section aria-labelledby="admin-list-heading">
        <h2 id="admin-list-heading">Administradores</h2>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setSearch(searchInput.trim());
          }}
        >
          <label htmlFor="admin-search">Pesquisar por nome ou e-mail</label>
          <input
            id="admin-search"
            maxLength={100}
            onChange={(event) => setSearchInput(event.target.value)}
            value={searchInput}
          />
          <button disabled={pending} type="submit">
            Pesquisar
          </button>
        </form>
        <label htmlFor="admin-action-reason">
          Motivo para ativar/desativar
        </label>
        <textarea
          id="admin-action-reason"
          maxLength={1000}
          onChange={(event) => setActionReason(event.target.value)}
          value={actionReason}
        />
        {error ? <p role="alert">{error}</p> : null}
        {notice ? <p role="status">{notice}</p> : null}
        {accounts.length === 0 && !pending ? (
          <p>Nenhuma conta administrativa encontrada.</p>
        ) : (
          <ul>
            {accounts.map((account) => (
              <AdministratorAccountRow
                account={account}
                key={account.id}
                onStatusChange={() => handleStatusChange(account)}
                onUpdated={() => refreshAccounts()}
                pending={pending}
              />
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="admin-audit-heading">
        <h2 id="admin-audit-heading">Auditoria de contas</h2>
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

function AdministratorAccountRow({
  account,
  pending,
  onStatusChange,
  onUpdated,
}: {
  account: AdministratorAccount;
  pending: boolean;
  onStatusChange: () => Promise<void>;
  onUpdated: () => Promise<void>;
}) {
  const [fullName, setFullName] = useState(account.fullName);
  const [email, setEmail] = useState(account.email);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submitUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const result = await updateAdministrator(account.id, {
        fullName,
        email,
        reason,
      });
      setFullName(result.user.fullName);
      setEmail(result.user.email);
      setReason('');
      await onUpdated();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível atualizar a conta.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <li>
      <strong>{account.fullName}</strong> — {account.email} — {account.status}
      {account.passwordChangeRequired ? (
        <span> — aguardando troca da senha temporária</span>
      ) : null}
      <button
        disabled={pending}
        onClick={() => void onStatusChange()}
        type="button"
      >
        {account.status === 'ACTIVE' ? 'Desativar' : 'Reativar'}
      </button>
      <details>
        <summary>Atualizar dados</summary>
        <form className="auth-form" onSubmit={submitUpdate}>
          <label htmlFor={`admin-name-${account.id}`}>Nome</label>
          <input
            id={`admin-name-${account.id}`}
            maxLength={200}
            onChange={(event) => setFullName(event.target.value)}
            required
            value={fullName}
          />
          <label htmlFor={`admin-email-${account.id}`}>E-mail</label>
          <input
            id={`admin-email-${account.id}`}
            onChange={(event) => setEmail(event.target.value)}
            required
            type="email"
            value={email}
          />
          <label htmlFor={`admin-reason-${account.id}`}>Justificativa</label>
          <textarea
            id={`admin-reason-${account.id}`}
            maxLength={1000}
            onChange={(event) => setReason(event.target.value)}
            required
            value={reason}
          />
          {error ? <p role="alert">{error}</p> : null}
          <button disabled={saving} type="submit">
            {saving ? 'Salvando...' : 'Salvar atualização'}
          </button>
        </form>
      </details>
    </li>
  );
}
