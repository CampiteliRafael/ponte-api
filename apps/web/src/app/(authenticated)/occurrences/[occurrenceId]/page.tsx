import { OccurrenceDetailWorkspace } from '../occurrence-detail-workspace';

interface OccurrencePageProps {
  params: Promise<{ occurrenceId: string }>;
}

export default async function OccurrencePage({ params }: OccurrencePageProps) {
  const { occurrenceId } = await params;
  return <OccurrenceDetailWorkspace occurrenceId={occurrenceId} />;
}
