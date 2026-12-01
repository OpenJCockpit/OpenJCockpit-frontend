import { createContext, useContext, useMemo, useSyncExternalStore } from 'react';

import type { Autosave, SaveStatus, WorkflowBackend } from '../../persistence';
import type { ActionContext } from '../../persistence/workflowActions';
import { workflowStore } from '../../store';

export interface Persistence {
  backend: WorkflowBackend;
  autosave: Autosave;
  download: (text: string, filename: string) => void;
  /** Rejects when the clipboard is unavailable or denied. */
  copyText: (text: string) => Promise<void>;
}

export const PersistenceContext = createContext<Persistence | null>(null);

/** Null when no provider is mounted (tests and App on its own): persistence controls are then hidden. */
export function usePersistence(): Persistence | null {
  return useContext(PersistenceContext);
}

export function useActionContext(p: Persistence): ActionContext {
  return useMemo(() => ({ store: workflowStore, backend: p.backend, autosave: p.autosave }), [p]);
}

export function useSaveStatus(autosave: Autosave | undefined): SaveStatus | undefined {
  return useSyncExternalStore(
    (cb) => (autosave ? autosave.subscribe(cb) : () => {}),
    () => autosave?.getStatus()
  );
}
