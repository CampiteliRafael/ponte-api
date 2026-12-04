import { InitialPasswordForm } from './password-form';

export default function InitialPasswordPage() {
  return (
    <main className="auth-page">
      <section className="auth-card">
        <p className="eyebrow">Segurança da conta</p>
        <h1>Crie sua senha pessoal</h1>
        <p>
          Sua conta administrativa foi criada com uma senha temporária. Altere-a
          para continuar.
        </p>
        <InitialPasswordForm />
      </section>
    </main>
  );
}
