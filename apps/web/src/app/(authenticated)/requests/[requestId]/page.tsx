import { RequestDetailWorkspace } from './request-detail-workspace';

interface ServiceRequestDetailPageProps {
  params: Promise<{ requestId: string }>;
}

export default async function ServiceRequestDetailPage({
  params,
}: ServiceRequestDetailPageProps) {
  const { requestId } = await params;
  return <RequestDetailWorkspace requestId={requestId} />;
}
