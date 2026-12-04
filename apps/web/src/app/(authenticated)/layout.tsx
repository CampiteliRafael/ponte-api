import type { ReactNode } from 'react';
import { AuthenticatedAppLayout } from '@/components/authenticated-app-layout';

export default function AuthenticatedLayout({
  children,
}: {
  children: ReactNode;
}) {
  return <AuthenticatedAppLayout>{children}</AuthenticatedAppLayout>;
}
