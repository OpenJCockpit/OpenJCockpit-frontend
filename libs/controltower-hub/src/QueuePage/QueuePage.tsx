import { useSelectedProject } from '@openjcockpit/hub-contract';
import { TwoColumn } from '@openjcockpit/ui';
import { useQueueProposal, useSpecs } from '../hooks';
import { DispatchPanel } from './DispatchPanel';
import { QueueList } from './QueueList';

/** The specs that may go to the spec queue now, and the opt-in dispatch. */
export function QueuePage() {
  const project = useSelectedProject();
  const queue = useQueueProposal(project.id);
  const specs = useSpecs(project.id);
  return (
    <TwoColumn>
      <QueueList query={queue} specs={specs.data} />
      <DispatchPanel projectId={project.id} ready={queue.data ?? []} specs={specs.data} />
    </TwoColumn>
  );
}
