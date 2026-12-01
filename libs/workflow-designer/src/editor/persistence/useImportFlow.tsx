import { useCallback, useMemo, useState, type ReactElement } from 'react';

import { importWorkflowText, type ImportOutcome } from '../../persistence';
import ImportDialog from './ImportDialog';
import { useAutoLayout } from '../shared/useAutoLayout';
import { usePersistence } from '../shared/persistenceContext';
import { workflowStore } from '../../store';

/**
 * The import flow shared by the toolbar's file picker and drag and drop. `dialog` is the result
 * dialog to render, or null. Without a persistence provider, `importText` does nothing.
 */
export function useImportFlow(): { importText: (text: string) => void; dialog: ReactElement | null } {
  const persistence = usePersistence();
  const ctx = useMemo(
    () => (persistence ? { store: workflowStore, backend: persistence.backend, autosave: persistence.autosave } : undefined),
    [persistence]
  );
  const { runAutoLayout } = useAutoLayout();
  const [imported, setImported] = useState<{ outcome: ImportOutcome; text: string; layoutFailed?: boolean }>();

  const run = useCallback(
    (text: string, discardUnsaved = false) => {
      if (!ctx) return;
      const outcome = importWorkflowText(ctx, text, { discardUnsaved });
      const show = (layoutFailed?: boolean) => setImported({ outcome, text, layoutFailed });
      if (!outcome.ok) return show();
      if (!outcome.noLayout) {
        if (outcome.renamedId) show();
        else setImported(undefined);
        return;
      }
      // Nodes need a frame to render and be measured before they can be laid out.
      const cleanBefore = !workflowStore.getState().dirty;
      requestAnimationFrame(() => {
        void runAutoLayout().then((ok) => {
          if (!ok) return show(true);
          const state = workflowStore.getState();
          state.clearHistory();
          if (cleanBefore) state.markSaved();
          if (outcome.renamedId) show();
          else setImported(undefined);
        });
      });
    },
    [ctx, runAutoLayout]
  );

  const dialog = imported ? (
    <ImportDialog
      outcome={imported.outcome}
      layoutFailed={imported.layoutFailed}
      onClose={() => setImported(undefined)}
      onRetryDiscarding={() => run(imported.text, true)}
    />
  ) : null;

  return { importText: (text) => run(text), dialog };
}
