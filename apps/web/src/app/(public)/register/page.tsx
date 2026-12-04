import Link from 'next/link';
import { RegisterForm } from './register-form';

export default function RegisterPage() {
  return (
    <main className="auth-page">
      <section className="auth-card auth-card-wide">
        <h1>Criar conta</h1>
        <p>Escolha como deseja participar da plataforma.</p>
        <RegisterForm />
        <p className="auth-switch">
          Já tem uma conta? <Link href="/login">Entrar</Link>
        </p>
      </section>
    </main>
  );
}
