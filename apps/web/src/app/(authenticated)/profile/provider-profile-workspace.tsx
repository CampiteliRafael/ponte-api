'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { useAuth } from '@/components/auth-provider';
import type { ProviderServiceCategory } from '@/lib/auth-client';
import {
  getMyProviderProfile,
  setMyProviderProfileActive,
  updateMyProviderProfile,
  type ProviderProfile,
} from '@/lib/provider-client';

const categories: Array<[ProviderServiceCategory, string]> = [
  ['TECHNOLOGY', 'Tecnologia e informática'],
  ['HOME_REPAIRS', 'Reformas e reparos'],
  ['CLEANING_MAINTENANCE', 'Limpeza e manutenção'],
  ['DESIGN_COMMUNICATION', 'Design e comunicação'],
  ['LESSONS_CONSULTING', 'Aulas e consultoria'],
  ['OTHER', 'Outros serviços'],
];

export function ProviderProfileWorkspace() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [profile, setProfile] = useState<ProviderProfile | null>(null);
  const [professionalName, setProfessionalName] = useState('');
  const [servicesDescription, setServicesDescription] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [serviceCategories, setServiceCategories] = useState<
    ProviderServiceCategory[]
  >([]);
  const [serviceModes, setServiceModes] = useState<
    Array<'IN_PERSON' | 'REMOTE'>
  >([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const profileLoadId = useRef(0);
  const formRevision = useRef(0);
  const savedFormRevision = useRef(0);

  const load = useCallback(async () => {
    const loadId = ++profileLoadId.current;
    const revision = formRevision.current;
    try {
      const result = await getMyProviderProfile();
      if (loadId !== profileLoadId.current) return;
      setProfile(result);
      if (
        revision !== formRevision.current ||
        revision !== savedFormRevision.current
      ) {
        return;
      }
      setProfessionalName(result.professionalName);
      setServicesDescription(result.servicesDescription);
      setPhone(result.phone ?? '');
      setCity(result.city ?? '');
      setState(result.state ?? '');
      setServiceCategories(result.serviceCategories);
      setServiceModes(result.serviceModes);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível carregar seu perfil.',
      );
    }
  }, []);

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
    void load();
  }, [authLoading, user, router, load]);

  function markFormChanged() {
    formRevision.current += 1;
  }

  function toggleCategory(value: ProviderServiceCategory) {
    markFormChanged();
    setServiceCategories((current) =>
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value],
    );
  }
  function toggleMode(value: 'IN_PERSON' | 'REMOTE') {
    markFormChanged();
    setServiceModes((current) =>
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value],
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await updateMyProviderProfile({
        professionalName,
        servicesDescription,
        phone: phone || null,
        city: city || null,
        state: state || null,
        serviceCategories,
        serviceModes,
      });
      savedFormRevision.current = formRevision.current;
      setNotice('Perfil atualizado.');
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível atualizar o perfil.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive() {
    if (!profile) return;
    if (
      profile.isActive &&
      !window.confirm(
        'Desativar o perfil público? Ele deixará de aparecer nas buscas e não poderá enviar novas propostas. Propostas e contratações existentes serão preservadas.',
      )
    ) {
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await setMyProviderProfileActive(!profile.isActive);
      setProfile((current) =>
        current ? { ...current, isActive: result.isActive } : current,
      );
      setNotice(
        result.isActive
          ? 'Perfil público ativado.'
          : 'Perfil público desativado. Você não receberá novas oportunidades enquanto estiver inativo.',
      );
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível alterar a disponibilidade do perfil.',
      );
    } finally {
      setBusy(false);
    }
  }

  if (authLoading)
    return (
      <main className="requests-page">
        <p role="status">Verificando sua sessão...</p>
      </main>
    );
  if (!user || user.role !== 'PROVIDER') {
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
          <h1>Meu perfil profissional</h1>
          <p>
            Gerencie as informações exibidas aos clientes na busca de
            prestadores.
          </p>
        </div>
        <Link
          className="auth-button auth-button-secondary auth-button-link"
          href="/requests"
        >
          Solicitações disponíveis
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
      {profile ? (
        <>
          <section className="requests-panel">
            <div className="request-card-heading">
              <h2>Visibilidade pública</h2>
              <span
                className={
                  profile.isActive
                    ? 'request-status request-status-open'
                    : 'request-status'
                }
              >
                {profile.isActive ? 'Ativo' : 'Inativo'}
              </span>
            </div>
            <p>
              {profile.isActive
                ? 'Seu perfil aparece na busca de prestadores e você pode enviar novas propostas.'
                : 'Seu perfil não aparece nas buscas e você não pode enviar novas propostas. Propostas existentes e contratações são preservadas.'}
            </p>
            <div className="contracts-actions">
              <button
                className={
                  profile.isActive
                    ? 'auth-button auth-button-secondary'
                    : 'auth-button'
                }
                disabled={busy}
                onClick={() => void toggleActive()}
                type="button"
              >
                {profile.isActive
                  ? 'Desativar perfil público'
                  : 'Reativar perfil público'}
              </button>
            </div>
          </section>
          <section className="requests-panel">
            <h2>Informações profissionais</h2>
            <form className="auth-form" onSubmit={submit}>
              <label htmlFor="professional-name">
                Nome profissional ou comercial
              </label>
              <input
                disabled={busy}
                id="professional-name"
                maxLength={160}
                required
                value={professionalName}
                onChange={(event) => {
                  markFormChanged();
                  setProfessionalName(event.target.value);
                }}
              />
              <label htmlFor="services-description">
                Descrição dos serviços oferecidos
              </label>
              <textarea
                disabled={busy}
                id="services-description"
                maxLength={5000}
                required
                rows={5}
                value={servicesDescription}
                onChange={(event) => {
                  markFormChanged();
                  setServicesDescription(event.target.value);
                }}
              />
              <label htmlFor="provider-phone">Telefone (opcional)</label>
              <input
                disabled={busy}
                id="provider-phone"
                value={phone}
                onChange={(event) => {
                  markFormChanged();
                  setPhone(event.target.value);
                }}
              />
              <label htmlFor="provider-city">
                Cidade de atuação (opcional)
              </label>
              <input
                disabled={busy}
                id="provider-city"
                maxLength={120}
                value={city}
                onChange={(event) => {
                  markFormChanged();
                  setCity(event.target.value);
                }}
              />
              <label htmlFor="provider-state">
                Estado de atuação (opcional)
              </label>
              <input
                disabled={busy}
                id="provider-state"
                maxLength={80}
                value={state}
                onChange={(event) => {
                  markFormChanged();
                  setState(event.target.value);
                }}
              />
              <fieldset className="auth-fieldset" disabled={busy}>
                <legend>Categorias atendidas</legend>
                {categories.map(([value, label]) => (
                  <label className="auth-check" key={value}>
                    <input
                      type="checkbox"
                      checked={serviceCategories.includes(value)}
                      onChange={() => toggleCategory(value)}
                    />
                    {label}
                  </label>
                ))}
              </fieldset>
              <fieldset className="auth-fieldset" disabled={busy}>
                <legend>Modalidades de atendimento</legend>
                <label className="auth-check">
                  <input
                    type="checkbox"
                    checked={serviceModes.includes('IN_PERSON')}
                    onChange={() => toggleMode('IN_PERSON')}
                  />
                  Presencial
                </label>
                <label className="auth-check">
                  <input
                    type="checkbox"
                    checked={serviceModes.includes('REMOTE')}
                    onChange={() => toggleMode('REMOTE')}
                  />
                  Remoto
                </label>
              </fieldset>
              <button className="auth-button" disabled={busy} type="submit">
                {busy ? 'Salvando...' : 'Salvar alterações'}
              </button>
            </form>
          </section>
          <section className="requests-panel">
            <h2>Histórico recente do perfil</h2>
            {profile.auditEvents.length ? (
              <ol className="contracts-attempt-list">
                {profile.auditEvents.map((event, index) => (
                  <li key={`${event.action}-${event.occurredAt}-${index}`}>
                    {event.action === 'PROFILE_UPDATED'
                      ? 'Perfil atualizado'
                      : event.action === 'PROFILE_ACTIVATED'
                        ? 'Perfil ativado'
                        : 'Perfil desativado'}{' '}
                    ·{' '}
                    {new Intl.DateTimeFormat('pt-BR', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    }).format(new Date(event.occurredAt))}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="auth-muted">Nenhum evento registrado.</p>
            )}
          </section>
        </>
      ) : error ? null : (
        <section className="requests-panel">
          <p role="status">Carregando perfil...</p>
        </section>
      )}
    </main>
  );
}
