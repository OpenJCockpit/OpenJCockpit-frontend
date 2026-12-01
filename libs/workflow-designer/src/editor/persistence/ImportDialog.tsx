import type { ImportOutcome } from '../../persistence';
import Dialog, { DialogActions } from '../shared/Dialog';

const MAX_PATHS = 10;

interface Props {
  outcome: ImportOutcome;
  /** The file had no positions and automatic layout failed. */
  layoutFailed?: boolean | undefined;
  onClose(): void;
}

export default function ImportDialog({ outcome, layoutFailed, onClose }: Props) {
  if (outcome.ok) {
    return (
      <Dialog title="Imported" onClose={onClose}>
        {layoutFailed && (
          <p>
            This file has no layout and it couldn&apos;t be arranged. Nodes are stacked at the
            origin.
          </p>
        )}
        <DialogActions>
          <button type="button" onClick={onClose}>
            Close
          </button>
        </DialogActions>
      </Dialog>
    );
  }

  const { error } = outcome;
  const issues = error.kind === 'invalid' ? error.issues : [];
  return (
    <Dialog title="Can't import this file" onClose={onClose}>
      <p role="alert">{error.message}</p>
      {issues.length > 0 && (
        <ul>
          {issues.slice(0, MAX_PATHS).map((i, index) => (
            <li key={index}>
              <code>{i.path}</code>: {i.message}
            </li>
          ))}
          {issues.length > MAX_PATHS && <li>and {issues.length - MAX_PATHS} more</li>}
        </ul>
      )}
      <DialogActions>
        <button type="button" onClick={onClose}>
          Close
        </button>
      </DialogActions>
    </Dialog>
  );
}
