import { useGraphCatalog } from '@openjcockpit/workflow';
import {
  createWorkflowStore,
  WithWorkflowDesignerTranslations,
  WorkflowDesigner,
  type WorkflowStoreApi,
} from '@openjcockpit/workflow-designer';

// The draft is local: nothing is saved yet, so it only has to outlive switching design tabs.
let draft: WorkflowStoreApi | undefined;

/** Lazy chunk: pulls in the designer, React Flow included, only when the Graph tab opens. */
export default function GraphDesignerPanel() {
  draft ??= createWorkflowStore();
  return (
    <WithWorkflowDesignerTranslations>
      <WorkflowDesigner store={draft} catalog={useGraphCatalog()} />
    </WithWorkflowDesignerTranslations>
  );
}
