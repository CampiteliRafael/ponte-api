import Link from 'next/link';
import { LoginForm } from './login-form';

export default function LoginPage() {
  return (
    <main className="auth-page">
      <section className="auth-card">
        <h1>Entrar</h1>
        <p>Acesse sua conta para continuar.</p>
        <LoginForm />
        <p className="auth-switch">
          Ainda não tem uma conta? <Link href="/register">Cadastre-se</Link>
        </p>
      </section>
    </main>
  );
}
