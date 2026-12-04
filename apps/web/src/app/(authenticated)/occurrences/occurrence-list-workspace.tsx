'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { listMyContracts, type Contract } from '@/lib/contract-client';
import {
  listMyOccurrences,
  openOccurrence,
  type OccurrenceSummary,
} from '@/lib/occurrence-client';

function isEligible(contract: Contract) {
  if (contract.status === 'CANCELLED') return false;
  if (!contract.completedAt) return true;
  return (
    Date.now() - new Date(contract.completedAt).getTime() <=
    7 * 24 * 60 * 60_000
  );
}

export function OccurrenceListWorkspace() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [occurrences, setOccurrences] = useState<OccurrenceSummary[]>([]);
  const [contractId, setContractId] = useState('');
  const [reason, setReason] = useState('');
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    if (!user || (user.role !== 'CLIENT' && user.role !== 'PROVIDER')) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [nextContracts, nextOccurrences] = await Promise.all([
        listMyContracts(),
        listMyOccurrences(),
      ]);
      setContracts(nextContracts);
      setOccurrences(nextOccurrences);
      setContractId(
        (current) => current || nextContracts.find(isEligible)?.id || '',
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível carregar as ocorrências.',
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
    if (user.role !== 'CLIENT' && user.role !== 'PROVIDER') {
      router.replace('/');
      return;
    }
    void refresh();
  }, [authLoading, user, router, refresh]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const created = await openOccurrence({
        contractId,
        reason,
        description,
        attachments: files,
      });
      router.push(`/occurrences/${created.id}`);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível registrar a ocorrência.',
      );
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
        <p role="status">Carregando ocorrências...</p>
      </main>
    );
  }
  if (!user || (user.role !== 'CLIENT' && user.role !== 'PROVIDER')) {
    return (
      <main className="requests-page">
        <p role="status">Redirecionando...</p>
      </main>
    );
  }

  const eligibleContracts = contracts.filter(isEligible);
  return (
    <main className="requests-page">
      <header className="requests-header">
        <div>
          <h1>Ocorrências</h1>
          <p>
            Registre fatos relacionados à contratação e acompanhe as respostas e
            decisões.
          </p>
        </div>
        <Link
          className="auth-button auth-button-secondary auth-button-link"
          href="/contracts"
        >
          Minhas contratações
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
        <h2>Minhas ocorrências ({occurrences.length})</h2>
        {occurrences.length === 0 ? (
          <p className="auth-muted">Você ainda não registrou ocorrências.</p>
        ) : (
          <div className="requests-list">
            {occurrences.map((occurrence) => (
              <article className="request-card" key={occurrence.id}>
                <div className="request-card-heading">
                  <h3>{occurrence.reason}</h3>
                  <span className="request-status">{occurrence.status}</span>
                </div>
                <p>{occurrence.contract.serviceRequest.title}</p>
                <Link href={`/occurrences/${occurrence.id}`}>
                  Abrir histórico
                </Link>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="requests-panel">
        <h2>Registrar uma ocorrência</h2>
        {eligibleContracts.length === 0 ? (
          <p className="auth-muted">
            Não há contratações dentro do prazo permitido para abertura.
          </p>
        ) : (
          <form className="auth-form" onSubmit={(event) => void submit(event)}>
            <label>
              Contratação
              <select
                onChange={(event) => setContractId(event.target.value)}
                required
                value={contractId}
              >
                {eligibleContracts.map((contract) => (
                  <option key={contract.id} value={contract.id}>
                    {contract.serviceRequest.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Motivo
              <input
                maxLength={120}
                onChange={(event) => setReason(event.target.value)}
                required
                value={reason}
              />
            </label>
            <label>
              Descrição do fato
              <textarea
                maxLength={5000}
                onChange={(event) => setDescription(event.target.value)}
                required
                rows={5}
                value={description}
              />
            </label>
            <label>
              Evidências (JPG, PNG, WEBP ou PDF; até 3 arquivos, 5 MB cada)
              <input
                accept="image/jpeg,image/png,image/webp,application/pdf"
                multiple
                onChange={(event) => chooseFiles(event.target.files)}
                type="file"
              />
            </label>
            {files.length ? (
              <p>{files.length} arquivo(s) selecionado(s).</p>
            ) : null}
            <button
              className="auth-button"
              disabled={busy || !contractId}
              type="submit"
            >
              {busy ? 'Registrando...' : 'Registrar ocorrência'}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
