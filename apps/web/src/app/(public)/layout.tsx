import type { ReactNode } from 'react';
import { PublicAppLayout } from '@/components/public-app-layout';

export default function PublicLayout({ children }: { children: ReactNode }) {
  return <PublicAppLayout>{children}</PublicAppLayout>;
}
