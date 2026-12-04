import { ProviderPublicProfile } from './provider-public-profile';

export default async function ProviderDetailsPage({
  params,
}: {
  params: Promise<{ providerId: string }>;
}) {
  const { providerId } = await params;
  return <ProviderPublicProfile providerId={providerId} />;
}
