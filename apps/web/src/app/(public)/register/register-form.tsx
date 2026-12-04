'use client';

import { useState, type FormEvent } from 'react';
import {
  registerAccount,
  type ProviderServiceCategory,
  type RegistrationInput,
} from '@/lib/auth-client';

export function RegisterForm() {
  const [role, setRole] = useState<'CLIENT' | 'PROVIDER'>('CLIENT');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [professionalName, setProfessionalName] = useState('');
  const [servicesDescription, setServicesDescription] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [serviceCategories, setServiceCategories] = useState<
    ProviderServiceCategory[]
  >([]);
  const [serviceModes, setServiceModes] = useState<
    Array<'IN_PERSON' | 'REMOTE'>
  >([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  function toggleCategory(category: ProviderServiceCategory) {
    setServiceCategories((current) =>
      current.includes(category)
        ? current.filter((item) => item !== category)
        : [...current, category],
    );
  }

  function toggleMode(mode: 'IN_PERSON' | 'REMOTE') {
    setServiceModes((current) =>
      current.includes(mode)
        ? current.filter((item) => item !== mode)
        : [...current, mode],
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setMessage('');
    setPending(true);

    const common = {
      fullName,
      email,
      password,
      phone: phone || null,
    };
    const input: RegistrationInput =
      role === 'CLIENT'
        ? { ...common, role: 'CLIENT' }
        : {
            ...common,
            role: 'PROVIDER',
            professionalName,
            servicesDescription,
            city: city || null,
            state: state || null,
            serviceCategories,
            serviceModes,
          };

    try {
      await registerAccount(input);
      setPassword('');
      setMessage(
        'Cadastro concluído. A verificação de e-mail está desativada nesta versão; você já pode entrar normalmente.',
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível criar a conta. Tente novamente.',
      );
    } finally {
      setPending(false);
    }
  }

  if (message) {
    return (
      <div className="auth-feedback" role="status">
        <p>{message}</p>
        <a className="auth-button auth-button-link" href="/login">
          Ir para login
        </a>
      </div>
    );
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit}>
      <label htmlFor="role">Tipo de conta</label>
      <select
        id="role"
        onChange={(event) =>
          setRole(event.target.value as 'CLIENT' | 'PROVIDER')
        }
        value={role}
      >
        <option value="CLIENT">Cliente</option>
        <option value="PROVIDER">Prestador</option>
      </select>

      <label htmlFor="fullName">Nome completo</label>
      <input
        autoComplete="name"
        id="fullName"
        onChange={(event) => setFullName(event.target.value)}
        required
        value={fullName}
      />

      <label htmlFor="email">E-mail</label>
      <input
        autoComplete="email"
        id="email"
        onChange={(event) => setEmail(event.target.value)}
        required
        type="email"
        value={email}
      />

      <label htmlFor="password">Senha</label>
      <input
        autoComplete="new-password"
        id="password"
        onChange={(event) => setPassword(event.target.value)}
        required
        type="password"
        value={password}
      />

      <label htmlFor="phone">Telefone (opcional)</label>
      <input
        autoComplete="tel"
        id="phone"
        onChange={(event) => setPhone(event.target.value)}
        value={phone}
      />

      {role === 'PROVIDER' ? (
        <>
          <label htmlFor="professionalName">
            Nome profissional ou comercial
          </label>
          <input
            id="professionalName"
            onChange={(event) => setProfessionalName(event.target.value)}
            required
            value={professionalName}
          />
          <label htmlFor="servicesDescription">Descrição dos serviços</label>
          <textarea
            id="servicesDescription"
            onChange={(event) => setServicesDescription(event.target.value)}
            required
            rows={4}
            value={servicesDescription}
          />
          <fieldset className="auth-fieldset">
            <legend>Categorias de serviço (opcional)</legend>
            {(
              [
                ['TECHNOLOGY', 'Tecnologia e informática'],
                ['HOME_REPAIRS', 'Reformas e reparos'],
                ['CLEANING_MAINTENANCE', 'Limpeza e manutenção'],
                ['DESIGN_COMMUNICATION', 'Design e comunicação'],
                ['LESSONS_CONSULTING', 'Aulas e consultoria'],
                ['OTHER', 'Outros'],
              ] as Array<[ProviderServiceCategory, string]>
            ).map(([category, label]) => (
              <label className="auth-check" key={category}>
                <input
                  checked={serviceCategories.includes(category)}
                  onChange={() => toggleCategory(category)}
                  type="checkbox"
                />
                {label}
              </label>
            ))}
          </fieldset>
          <label htmlFor="city">Cidade (opcional)</label>
          <input
            id="city"
            onChange={(event) => setCity(event.target.value)}
            value={city}
          />
          <label htmlFor="state">Estado (opcional)</label>
          <input
            id="state"
            maxLength={2}
            onChange={(event) => setState(event.target.value.toUpperCase())}
            value={state}
          />
          <fieldset className="auth-fieldset">
            <legend>Modalidades de atendimento</legend>
            <label className="auth-check">
              <input
                checked={serviceModes.includes('IN_PERSON')}
                onChange={() => toggleMode('IN_PERSON')}
                type="checkbox"
              />
              Presencial
            </label>
            <label className="auth-check">
              <input
                checked={serviceModes.includes('REMOTE')}
                onChange={() => toggleMode('REMOTE')}
                type="checkbox"
              />
              Remoto
            </label>
          </fieldset>
        </>
      ) : null}

      {error ? (
        <p className="auth-error" role="alert">
          {error}
        </p>
      ) : null}
      <button className="auth-button" disabled={pending} type="submit">
        {pending ? 'Criando conta...' : 'Criar conta'}
      </button>
      <p className="auth-muted">
        Verificação de e-mail e recuperação de senha estão desativadas e são
        apenas simulações.
      </p>
    </form>
  );
}
