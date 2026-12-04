'use client';

import Link from 'next/link';
import { useAuth } from '@/components/auth-provider';
import { NotificationInbox } from '@/components/notification-inbox';

const clientLinks = [
  {
    title: 'Publicar uma solicitação',
    description: 'Explique o que precisa e receba propostas de profissionais.',
    href: '/requests',
    action: 'Criar solicitação',
    marker: '01',
  },
  {
    title: 'Encontrar prestadores',
    description:
      'Explore perfis profissionais e encontre quem combina com seu projeto.',
    href: '/providers',
    action: 'Explorar profissionais',
    marker: '02',
  },
  {
    title: 'Minhas contratações',
    description: 'Acompanhe serviços contratados e as etapas de pagamento.',
    href: '/contracts',
    action: 'Acompanhar',
    marker: '03',
  },
];

const providerLinks = [
  {
    title: 'Encontrar oportunidades',
    description:
      'Descubra solicitações abertas que combinam com seus serviços.',
    href: '/requests',
    action: 'Ver oportunidades',
    marker: '01',
  },
  {
    title: 'Minhas propostas',
    description:
      'Acompanhe propostas enviadas, prazos e respostas dos clientes.',
    href: '/proposals',
    action: 'Acompanhar propostas',
    marker: '02',
  },
  {
    title: 'Minhas contratações',
    description: 'Organize os serviços aceitos e acompanhe cada etapa.',
    href: '/contracts',
    action: 'Ver contratações',
    marker: '03',
  },
  {
    title: 'Perfil profissional',
    description:
      'Mantenha sua apresentação e informações profissionais atualizadas.',
    href: '/profile',
    action: 'Editar perfil',
    marker: '04',
  },
];

const adminLinks = [
  {
    title: 'Acompanhar ocorrências',
    description: 'Consulte a fila, as atribuições e os prazos em andamento.',
    href: '/admin/occurrences',
    action: 'Abrir ocorrências',
    marker: '01',
  },
  {
    title: 'Consultar usuários',
    description: 'Pesquise contas e conduza revisões de acesso.',
    href: '/admin/users',
    action: 'Abrir usuários',
    marker: '02',
  },
];

const superAdminLinks = [
  ...adminLinks,
  {
    title: 'Contas administrativas',
    description: 'Gerencie as contas e atribuições administrativas.',
    href: '/admin/accounts',
    action: 'Gerenciar contas',
    marker: '03',
  },
];

const categories = [
  'Tecnologia e informática',
  'Reformas e reparos',
  'Limpeza e manutenção',
  'Design e comunicação',
  'Aulas e consultoria',
  'Outros serviços',
];

export function HomeContent() {
  const { user, loading, sessionError } = useAuth();

  if (!user) {
    if (loading && !sessionError) {
      return (
        <main className="home-public home-session-loading" role="status">
          Verificando sua sessão...
        </main>
      );
    }

    return (
      <main className="home-public" id="inicio">
        <section className="public-hero" aria-labelledby="public-hero-title">
          <div className="public-hero-copy">
            <span className="eyebrow">
              <span className="eyebrow-dot" /> Conexões que viram realizações
            </span>
            <h1 id="public-hero-title">
              O serviço que você precisa. A oportunidade que você procura.
            </h1>
            <p className="public-hero-description">
              Um espaço para aproximar pessoas e profissionais que sabem fazer
              acontecer. Publique uma necessidade ou encontre novas
              oportunidades para o seu trabalho.
            </p>
            <div className="public-hero-actions">
              <Link className="public-button" href="/register">
                Começar agora <span aria-hidden="true">↗</span>
              </Link>
              <Link className="public-text-link" href="/login">
                Já tenho uma conta <span aria-hidden="true">→</span>
              </Link>
            </div>
            <p className="public-hero-note">
              Cadastro para clientes e prestadores de serviços.
            </p>
          </div>
          <div
            className="public-hero-art"
            role="img"
            aria-label="Ilustração conceitual de conexão entre clientes e profissionais"
          >
            <div className="hero-orbit hero-orbit-one" />
            <div className="hero-orbit hero-orbit-two" />
            <div className="hero-center">
              <span className="hero-center-symbol">
                J<span>+</span>F
              </span>
              <span>
                Conexões reais,
                <br />
                trabalho em movimento.
              </span>
            </div>
            <div className="hero-float hero-float-top">
              <span className="float-icon">↗</span>
              <span>
                <strong>Novas possibilidades</strong>
                <small>Para quem precisa e para quem faz</small>
              </span>
            </div>
            <div className="hero-float hero-float-bottom">
              <span className="float-icon float-icon-soft">✓</span>
              <span>
                <strong>Do pedido à realização</strong>
                <small>Uma jornada em um só lugar</small>
              </span>
            </div>
          </div>
        </section>

        <section
          className="public-proof-strip"
          aria-label="Como a plataforma conecta pessoas"
        >
          <div>
            <strong>Para clientes</strong>
            <span>Encontre profissionais para sua necessidade.</span>
          </div>
          <div>
            <strong>Para prestadores</strong>
            <span>Apresente seu trabalho e encontre oportunidades.</span>
          </div>
          <div>
            <strong>Uma jornada organizada</strong>
            <span>Solicitações, propostas e contratações reunidas.</span>
          </div>
        </section>

        <section className="public-section" id="como-funciona">
          <div className="public-section-heading">
            <span className="eyebrow">Simples para começar</span>
            <h2>Do primeiro contato ao serviço realizado.</h2>
            <p>Uma experiência organizada para os dois lados da conexão.</p>
          </div>
          <div className="public-steps">
            <article className="public-step">
              <span className="step-number">01</span>
              <h3>Conte o que você precisa</h3>
              <p>
                O cliente descreve o serviço, informa detalhes e publica uma
                solicitação.
              </p>
            </article>
            <article className="public-step">
              <span className="step-number">02</span>
              <h3>Conecte-se com profissionais</h3>
              <p>
                Prestadores encontram oportunidades e enviam propostas com preço
                e prazo.
              </p>
            </article>
            <article className="public-step">
              <span className="step-number">03</span>
              <h3>Acompanhe a contratação</h3>
              <p>
                Após o aceite, cliente e prestador acompanham a execução e as
                etapas do serviço.
              </p>
            </article>
          </div>
        </section>

        <section className="public-categories" id="categorias">
          <div className="public-section-heading">
            <span className="eyebrow">Possibilidades</span>
            <h2>Diferentes necessidades. Talentos diversos.</h2>
            <p>
              Explore as categorias disponíveis para solicitações e perfis
              profissionais.
            </p>
          </div>
          <div className="public-category-grid">
            {categories.map((category, index) => (
              <div className="public-category" key={category}>
                <span>{String(index + 1).padStart(2, '0')}</span>
                <strong>{category}</strong>
                <span aria-hidden="true">↗</span>
              </div>
            ))}
          </div>
        </section>

        <section className="public-final-cta">
          <div>
            <span className="eyebrow">Vamos começar?</span>
            <h2>O próximo passo pode começar aqui.</h2>
            <p>Crie sua conta e participe da comunidade Ponte.</p>
          </div>
          <Link className="public-button public-button-light" href="/register">
            Criar minha conta <span aria-hidden="true">↗</span>
          </Link>
        </section>

        <footer className="public-footer">
          <Link className="public-brand public-brand-footer" href="/">
            <span className="brand-mark" aria-hidden="true">
              J
            </span>
            <span>
              juntos<span className="brand-accent">e</span>faz
            </span>
          </Link>
          <span>Conectando quem precisa a quem faz.</span>
          <span>© {new Date().getFullYear()} Ponte</span>
        </footer>
      </main>
    );
  }

  const isClient = user.role === 'CLIENT';
  const isProvider = user.role === 'PROVIDER';
  const cards = isClient
    ? clientLinks
    : isProvider
      ? providerLinks
      : user.role === 'SUPER_ADMIN'
        ? superAdminLinks
        : adminLinks;
  const roleLabel = isClient
    ? 'Área do cliente'
    : isProvider
      ? 'Área do prestador'
      : 'Área administrativa';
  const description = isClient
    ? 'Organize suas solicitações, encontre profissionais e acompanhe suas contratações.'
    : isProvider
      ? 'Encontre oportunidades, acompanhe suas propostas e mantenha seu perfil profissional em dia.'
      : 'Consulte ocorrências, usuários e as atividades administrativas disponíveis para sua conta.';

  return (
    <main className="home-private">
      <section className="private-welcome">
        <div>
          <span className="eyebrow">{roleLabel}</span>
          <h1>Olá, {user.fullName.split(' ')[0]}.</h1>
          <p>{description}</p>
        </div>
        <div className="private-welcome-mark" aria-hidden="true">
          J<span>+</span>F
        </div>
      </section>

      <section
        className="private-shortcuts"
        aria-labelledby="private-shortcuts-title"
      >
        <div className="private-section-heading">
          <div>
            <span className="eyebrow">Seu espaço de trabalho</span>
            <h2 id="private-shortcuts-title">Por onde deseja começar?</h2>
          </div>
          <span className="private-role-chip">
            {isClient ? 'Cliente' : isProvider ? 'Prestador' : 'Administração'}
          </span>
        </div>
        <div className="private-card-grid">
          {cards.map((card) => (
            <Link
              className="private-action-card"
              href={card.href}
              key={card.href}
            >
              <span className="private-card-marker">{card.marker}</span>
              <span className="private-card-arrow" aria-hidden="true">
                ↗
              </span>
              <h3>{card.title}</h3>
              <p>{card.description}</p>
              <span className="private-card-action">
                {card.action} <span aria-hidden="true">→</span>
              </span>
            </Link>
          ))}
        </div>
        {isClient ? (
          <p className="private-context-note">
            As propostas recebidas ficam disponíveis dentro do detalhe de cada
            solicitação.
          </p>
        ) : null}
      </section>
      {isClient || isProvider ? <NotificationInbox /> : null}
    </main>
  );
}
