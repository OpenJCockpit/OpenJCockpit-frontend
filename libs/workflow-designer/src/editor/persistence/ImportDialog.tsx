import { LATEST_SCHEMA_VERSION } from '@openjcockpit/workflow-designer-core';
import type { ImportOutcome } from '../../persistence';
import Dialog, { DialogActions } from '../shared/Dialog';
import { useTranslation } from '@openjcockpit/i18n';

const MAX_PATHS = 10;

interface Props {
  outcome: ImportOutcome;
  /** The file had no positions and automatic layout failed. */
  layoutFailed?: boolean | undefined;
  onClose(): void;
}

export default function ImportDialog({ outcome, layoutFailed, onClose }: Props) {
  const { t } = useTranslation('workflowDesigner');
  if (outcome.ok) {
    return (
      <Dialog title={t('importDialog.importedTitle')} onClose={onClose}>
        {layoutFailed && <p>{t('importDialog.layoutFailed')}</p>}
        <DialogActions>
          <button type="button" onClick={onClose}>
            {t('dialog.close')}
          </button>
        </DialogActions>
      </Dialog>
    );
  }

  const { error } = outcome;
  const issues = error.kind === 'invalid' ? error.issues : [];
  return (
    <Dialog title={t('importDialog.errorTitle')} onClose={onClose}>
      <p role="alert">
        {t(`importDialog.errors.${error.kind}`, {
          version: error.kind === 'newer-version' ? error.version : undefined,
          latest: LATEST_SCHEMA_VERSION,
          detail: error.kind === 'json' ? error.detail : undefined,
          defaultValue: error.message,
        })}
      </p>
      {issues.length > 0 && (
        <ul>
          {issues.slice(0, MAX_PATHS).map((i, index) => (
            <li key={index}>
              <code>{i.path}</code>: {i.message}
            </li>
          ))}
          {issues.length > MAX_PATHS && (
            <li>{t('importDialog.more', { count: issues.length - MAX_PATHS })}</li>
          )}
        </ul>
      )}
      <DialogActions>
        <button type="button" onClick={onClose}>
          {t('dialog.close')}
        </button>
      </DialogActions>
    </Dialog>
  );
}
