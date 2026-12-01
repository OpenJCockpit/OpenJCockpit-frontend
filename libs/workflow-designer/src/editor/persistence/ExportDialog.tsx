import type { ExportOutcome } from '../../persistence';
import Dialog, { DialogActions } from '../shared/Dialog';

type Blocked = Exclude<ExportOutcome, { ok: true }>;

interface Props {
  outcome: Blocked;
  onShowProblems(): void;
  onExportAnyway(): void;
  onClose(): void;
}

export default function ExportDialog({ outcome, onShowProblems, onExportAnyway, onClose }: Props) {
  if (outcome.reason === 'unrepresentable') {
    return (
      <Dialog title="Can't export" onClose={onClose}>
        <p>{outcome.message}</p>
        <DialogActions>
          <button type="button" onClick={onClose}>
            Close
          </button>
        </DialogActions>
      </Dialog>
    );
  }
  const n = outcome.errorCount;
  return (
    <Dialog title="Export with errors?" onClose={onClose}>
      <p>
        {n} {n === 1 ? 'error' : 'errors'}. A workflow with errors is likely to be rejected by the
        system that runs it.
      </p>
      <DialogActions>
        <button type="button" onClick={onShowProblems}>
          Show problems
        </button>
        <button type="button" onClick={onExportAnyway}>
          Export anyway
        </button>
        <button type="button" onClick={onClose}>
          Cancel
        </button>
      </DialogActions>
    </Dialog>
  );
}
