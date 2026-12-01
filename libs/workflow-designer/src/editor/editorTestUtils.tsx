import { ReactFlowProvider } from '@xyflow/react';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';

import { fromDefinition, type Workflow } from '@openjcockpit/workflow-designer-core';
import { serializeWorkflow } from '../persistence';
import { fixtureDefinition } from '../persistence/testUtils';
import { createWorkflowStore, WorkflowStoreProvider, type WorkflowStoreApi } from '../store';
import { useUiStore } from './uiStore';

export { fixtureDefinition, serializeWorkflow };

/**
 * The store of the most recent `renderWithStore`. A live binding, so tests can import it and drive
 * or assert on the document the rendered editor is showing.
 */
// eslint-disable-next-line import/no-mutable-exports -- a live binding keeps test bodies terse
export let workflowStore: WorkflowStoreApi = createWorkflowStore(
  fromDefinition(fixtureDefinition()),
);

/** Replaces `workflowStore` with a fresh one seeded from `def`, and resets shared UI state. */
export function resetStore(def: Workflow = fixtureDefinition()): WorkflowStoreApi {
  workflowStore = createWorkflowStore(fromDefinition(def));
  useUiStore.setState({ problemsOpen: false, shortcutsOpen: false, searchOpen: false });
  return workflowStore;
}

// Every test starts from a fresh demo document, so setup in `beforeEach` and renders see the same store.
beforeEach(() => {
  resetStore();
});

/**
 * Renders inside a WorkflowStoreProvider and ReactFlowProvider, on the current `workflowStore`
 * (or a fresh one seeded from `def`).
 */
export function renderWithStore(ui: ReactElement, def?: Workflow) {
  const store = def ? resetStore(def) : workflowStore;
  const result = render(
    <WorkflowStoreProvider store={store}>
      <ReactFlowProvider>{ui}</ReactFlowProvider>
    </WorkflowStoreProvider>,
  );
  const download = vi.fn();
  const copyText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
  return { ...result, store, download, copyText };
}
