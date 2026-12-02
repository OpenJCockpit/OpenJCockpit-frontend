import { TabBadge } from '@openjcockpit/ui';
import { useControlTowerCounts, useQueueProposal, useSpecs } from '../hooks';
import type { TabKey } from '../pages';

function DraftsBadge({ projectId }: { projectId: string }) {
  const specs = useSpecs(projectId).data;
  return <TabBadge count={specs?.filter((s) => s.status === 'DRAFT').length} accent />;
}

function ActiveInterviewsBadge({ projectId }: { projectId: string }) {
  return <TabBadge count={useControlTowerCounts(projectId).activeInterviews} accent />;
}

function ReadyBadge({ projectId }: { projectId: string }) {
  return <TabBadge count={useQueueProposal(projectId).data?.length} />;
}

/** The count next to a tab label: interviews in progress on Discovery interviews, drafts waiting for review on Specifications, ready specs on the Dispatch queue. Each badge only reads the query it needs. */
export function PageTabBadge({ tabKey, projectId }: { tabKey: TabKey; projectId: string }) {
  if (tabKey === 'interviews') return <ActiveInterviewsBadge projectId={projectId} />;
  if (tabKey === 'specs') return <DraftsBadge projectId={projectId} />;
  if (tabKey === 'queue') return <ReadyBadge projectId={projectId} />;
  return null;
}
