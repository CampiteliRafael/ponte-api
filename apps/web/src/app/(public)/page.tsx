import type { Metadata } from 'next';
import { HomeContent } from '@/app/home-content';

export const metadata: Metadata = {
  title: 'Ponte | Conecte-se a serviços e oportunidades',
  description:
    'Encontre profissionais para o que você precisa ou descubra novas oportunidades para o seu trabalho na plataforma Ponte.',
};

export default function HomePage() {
  return <HomeContent />;
}
