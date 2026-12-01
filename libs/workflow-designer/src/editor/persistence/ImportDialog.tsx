import type { ImportOutcome } from '../../persistence';
import Dialog from '../shared/Dialog';
import { describeError, isSaveFailure } from './persistenceMessages';

const MAX_PATHS = 10;

interface Props {
  outcome: ImportOutcome;
  /** The file had no positions and automatic layout failed. */
  layoutFailed?: boolean | undefined;
  onRetryDiscarding(): void;
  onClose(): void;
}

export default function ImportDialog({ outcome, layoutFailed, onRetryDiscarding, onClose }: Props) {
  if (outcome.ok) {
    return (
      <Dialog title="Imported" onClose={onClose}>
        {outcome.renamedId && <p>Imported as a copy, because a workflow with this id already exists.</p>}
        {layoutFailed && <p>This file has no layout and it couldn&apos;t be arranged. Nodes are stacked at the origin.</p>}
        <div className="dialog__actions">
          <button type="button" onClick={onClose}>
            Close
          </button>
        </div>
      </Dialog>
    );
  }

  if (outcome.source === 'storage') {
    return (
      <Dialog title="Import failed" onClose={onClose}>
        <p role="alert">{describeError(outcome.error)}</p>
        {isSaveFailure(outcome.error) && <p>Your latest changes couldn&apos;t be saved. Switch anyway?</p>}
        <div className="dialog__actions">
          {isSaveFailure(outcome.error) && (
            <button type="button" onClick={onRetryDiscarding}>
              Switch anyway
            </button>
          )}
          <button type="button" onClick={onClose}>
            Close
          </button>
        </div>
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
      <div className="dialog__actions">
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>
    </Dialog>
  );
}
