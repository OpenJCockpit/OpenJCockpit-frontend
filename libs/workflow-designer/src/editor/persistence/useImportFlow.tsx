import { useCallback, useState, type ReactElement } from 'react';

import { importWorkflowText, type ImportOutcome } from '../../persistence';
import { useWorkflowStoreApi } from '../../store';
import Dialog, { DialogActions } from '../shared/Dialog';
import { useAutoLayout } from '../shared/useAutoLayout';
import ImportDialog from './ImportDialog';
import { useTranslation } from '@openjcockpit/i18n';

/**
 * The import flow shared by the toolbar's file picker and drag and drop. `dialog` is the confirm or
 * result dialog to render, or null. Importing replaces the open workflow, so unsaved edits are
 * confirmed first.
 */
export function useImportFlow(): {
  importText: (text: string) => void;
  dialog: ReactElement | null;
} {
  const { t } = useTranslation('workflowDesigner');
  const store = useWorkflowStoreApi();
  const { runAutoLayout } = useAutoLayout();
  const [confirming, setConfirming] = useState<string>();
  const [imported, setImported] = useState<{ outcome: ImportOutcome; layoutFailed?: boolean }>();

  const run = useCallback(
    (text: string) => {
      setConfirming(undefined);
      const outcome = importWorkflowText(store, text);
      const show = (layoutFailed?: boolean) => setImported({ outcome, layoutFailed });
      if (!outcome.ok) return show();
      if (!outcome.noLayout) return setImported(undefined);
      // Nodes need a frame to render and be measured before they can be laid out.
      requestAnimationFrame(() => {
        void runAutoLayout().then((ok) => {
          if (!ok) return show(true);
          // The arrangement is part of opening the file, not an edit to undo or save.
          const state = store.getState();
          state.clearHistory();
          state.markSaved();
          setImported(undefined);
        });
      });
    },
    [store, runAutoLayout],
  );

  const importText = (text: string) => {
    if (store.getState().dirty) setConfirming(text);
    else run(text);
  };

  const dialog =
    confirming !== undefined ? (
      <Dialog title={t('importFlow.replaceTitle')} onClose={() => setConfirming(undefined)}>
        <p>{t('importFlow.replaceBody')}</p>
        <DialogActions>
          <button type="button" onClick={() => run(confirming)}>
            {t('importFlow.replace')}
          </button>
          <button type="button" onClick={() => setConfirming(undefined)}>
            {t('dialog.cancel')}
          </button>
        </DialogActions>
      </Dialog>
    ) : imported ? (
      <ImportDialog
        outcome={imported.outcome}
        layoutFailed={imported.layoutFailed}
        onClose={() => setImported(undefined)}
      />
    ) : null;

  return { importText, dialog };
}
