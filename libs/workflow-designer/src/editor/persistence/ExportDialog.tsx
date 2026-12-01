import type { ExportOutcome } from '../../persistence';
import Dialog, { DialogActions } from '../shared/Dialog';
import { useTranslation } from '@openjcockpit/i18n';

type Blocked = Exclude<ExportOutcome, { ok: true }>;

interface Props {
  outcome: Blocked;
  onShowProblems(): void;
  onExportAnyway(): void;
  onClose(): void;
}

export default function ExportDialog({ outcome, onShowProblems, onExportAnyway, onClose }: Props) {
  const { t } = useTranslation('workflowDesigner');
  if (outcome.reason === 'unrepresentable') {
    return (
      <Dialog title={t('exportDialog.cannotTitle')} onClose={onClose}>
        <p>{outcome.message}</p>
        <DialogActions>
          <button type="button" onClick={onClose}>
            {t('dialog.close')}
          </button>
        </DialogActions>
      </Dialog>
    );
  }
  const n = outcome.errorCount;
  return (
    <Dialog title={t('exportDialog.errorsTitle')} onClose={onClose}>
      <p>{t('exportDialog.errorsBody', { count: n })}</p>
      <DialogActions>
        <button type="button" onClick={onShowProblems}>
          {t('exportDialog.showProblems')}
        </button>
        <button type="button" onClick={onExportAnyway}>
          {t('exportDialog.exportAnyway')}
        </button>
        <button type="button" onClick={onClose}>
          {t('dialog.cancel')}
        </button>
      </DialogActions>
    </Dialog>
  );
}
