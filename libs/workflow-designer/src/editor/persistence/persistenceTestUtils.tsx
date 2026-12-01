import { ReactFlowProvider } from '@xyflow/react';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';

import { createAutosave, createLocalStorageBackend, serializeWorkflow, type Autosave, type WorkflowBackend } from '../../persistence';
import { FakeStorage, fixtureDefinition } from '../../persistence/testUtils';
import { fromDefinition, type Workflow } from '@openjcockpit/workflow-designer-core';
import { workflowStore } from '../../store';
import { PersistenceProvider } from './PersistenceProvider';
import { useUiStore } from '../uiStore';

export { fixtureDefinition, serializeWorkflow };

/** Resets the shared singleton store and UI state, then renders with an in-memory backend and a download spy. */
export function renderWithPersistence(
  ui: ReactElement,
  def: Workflow = fixtureDefinition(),
  seed?: (backend: WorkflowBackend, autosave: Autosave, storage: FakeStorage) => void
) {
  workflowStore.getState().loadWorkflow(fromDefinition(def));
  useUiStore.setState({ problemsOpen: false, workflowsOpen: false, shortcutsOpen: false, bootNotice: undefined });
  const storage = new FakeStorage();
  const backend = createLocalStorageBackend(storage);
  const autosave = createAutosave(workflowStore, backend);
  const download = vi.fn();
  const copyText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
  seed?.(backend, autosave, storage);
  const result = render(
    <PersistenceProvider backend={backend} autosave={autosave} download={download} copyText={copyText}>
      <ReactFlowProvider>{ui}</ReactFlowProvider>
    </PersistenceProvider>
  );
  return { ...result, storage, backend, autosave, download, copyText };
}
