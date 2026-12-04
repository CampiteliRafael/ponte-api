'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  getBlockReviewStatus,
  requestBlockReview,
} from '@/lib/account-block-review-client';

export default function AccountReviewPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [reason, setReason] = useState('');
  const [token, setToken] = useState('');
  const [statusToken, setStatusToken] = useState('');
  const [status, setStatus] = useState<{
    decision: string | null;
    decisionReason: string | null;
  } | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState(false);

  async function submitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError('');
    setNotice('');
    setToken('');
    try {
      const result = await requestBlockReview({ email, password, reason });
      if (result.reviewToken) {
        setToken(result.reviewToken);
        setNotice(
          'Solicitação recebida. Guarde o código para consultar a decisão posteriormente.',
        );
      } else {
        setNotice(
          'Se a conta estiver bloqueada e não houver uma revisão pendente, a solicitação será encaminhada.',
        );
      }
      setPassword('');
      setReason('');
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível enviar a solicitação.',
      );
    } finally {
      setPending(false);
    }
  }

  async function checkStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError('');
    setStatus(null);
    try {
      const result = await getBlockReviewStatus(statusToken);
      setStatus(result);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível consultar a revisão.',
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <p className="eyebrow">Suporte da conta</p>
        <h1>Revisão de bloqueio</h1>
        <p>
          O pedido não remove nem suspende o bloqueio. Um administrador avaliará
          as informações e registrará uma decisão. Sua senha será verificada
          para confirmar o controle da conta e não será armazenada no pedido.
        </p>
        <form className="auth-form" onSubmit={submitReview}>
          <label htmlFor="review-email">E-mail da conta</label>
          <input
            autoComplete="email"
            id="review-email"
            onChange={(event) => setEmail(event.target.value)}
            required
            type="email"
            value={email}
          />
          <label htmlFor="review-password">Senha atual da conta</label>
          <input
            autoComplete="current-password"
            id="review-password"
            onChange={(event) => setPassword(event.target.value)}
            required
            type="password"
            value={password}
          />
          <label htmlFor="review-reason">Justificativa</label>
          <textarea
            id="review-reason"
            maxLength={1000}
            onChange={(event) => setReason(event.target.value)}
            required
            value={reason}
          />
          <button className="auth-button" disabled={pending} type="submit">
            Enviar pedido
          </button>
        </form>
        {token ? (
          <p role="status">
            Código de consulta (exibido uma vez): <code>{token}</code>
          </p>
        ) : null}
        {notice ? <p role="status">{notice}</p> : null}
        <h2>Consultar uma solicitação</h2>
        <form className="auth-form" onSubmit={checkStatus}>
          <label htmlFor="review-token">Código de consulta</label>
          <input
            autoComplete="off"
            id="review-token"
            onChange={(event) => setStatusToken(event.target.value)}
            required
            value={statusToken}
          />
          <button className="auth-button" disabled={pending} type="submit">
            Consultar
          </button>
        </form>
        {status ? (
          <div role="status">
            <p>
              {status.decision
                ? `Decisão: ${status.decision}`
                : 'Sua solicitação ainda está pendente.'}
            </p>
            {status.decisionReason ? <p>{status.decisionReason}</p> : null}
          </div>
        ) : null}
        {error ? (
          <p className="auth-error" role="alert">
            {error}
          </p>
        ) : null}
        <Link href="/login">Voltar ao login</Link>
      </section>
    </main>
  );
}
