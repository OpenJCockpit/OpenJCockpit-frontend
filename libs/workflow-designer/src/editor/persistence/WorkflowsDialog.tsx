import { useRef, useState, type ChangeEvent } from 'react';

import {
  createFromDefinition,
  deleteWorkflow,
  duplicateWorkflow,
  exportAllWorkflows,
  importAllWorkflowsText,
  newWorkflow,
  openWorkflow,
  renameWorkflow,
  type ActionResult,
  type SaveError,
  type WorkflowSummary,
} from '../../persistence';
import Dialog from '../shared/Dialog';
import { exampleWorkflows } from './examples';
import { describeError, isSaveFailure } from './persistenceMessages';
import { useActionContext, usePersistence, type Persistence } from '../shared/persistenceContext';
import { workflowStore } from '../../store';

const MAX_SKIPPED = 10;

interface Props {
  onClose(): void;
}

export default function WorkflowsDialog({ onClose }: Props) {
  const persistence = usePersistence();
  if (!persistence) return null;
  return <Body persistence={persistence} onClose={onClose} />;
}

function Body({ persistence, onClose }: { persistence: Persistence; onClose(): void }) {
  const ctx = useActionContext(persistence);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState<{ error: SaveError; retry?: () => ActionResult; rowId?: string }>();
  const [confirmDelete, setConfirmDelete] = useState<string>();
  const [renaming, setRenaming] = useState<{ id: string; value: string }>();
  const [bulk, setBulk] = useState<{ ok: boolean; text: string }>();
  const importAllInput = useRef<HTMLInputElement>(null);
  const refresh = () => setVersion((v) => v + 1);

  const listed = persistence.backend.list();
  const items: WorkflowSummary[] = listed.ok ? listed.value : [];
  const currentId = workflowStore.getState().id;
  void version;

  /** Runs an operation. A failed save of the open workflow offers to switch anyway. */
  function run(op: (discardUnsaved: boolean) => ActionResult, rowId?: string, closeOnSuccess = true) {
    const result = op(false);
    if (result.ok) {
      setError(undefined);
      refresh();
      if (closeOnSuccess) onClose();
      return;
    }
    setError({
      error: result.error,
      rowId,
      ...(isSaveFailure(result.error) && {
        retry: () => {
          const retried = op(true);
          if (retried.ok) {
            setError(undefined);
            refresh();
            if (closeOnSuccess) onClose();
          }
          return retried;
        },
      }),
    });
  }

  const raw = error?.rowId ? persistence.backend.loadRaw(error.rowId) : undefined;

  function handleExportAll() {
    const out = exportAllWorkflows(ctx);
    if (!out.ok) {
      setBulk({ ok: false, text: describeError(out.error) });
      return;
    }
    persistence.download(out.text, out.filename);
    if (out.skipped.length === 0 && !out.unsavedCurrent) {
      setBulk(undefined);
      return;
    }
    const total = out.count + out.skipped.length;
    const parts = [
      out.skipped.length > 0
        ? `Backed up ${out.count} of ${total} workflow${total === 1 ? '' : 's'}.`
        : `Backed up ${out.count} workflow${out.count === 1 ? '' : 's'}.`,
    ];
    if (out.skipped.length > 0) {
      const names = out.skipped.slice(0, MAX_SKIPPED).map((s) => `"${s.name}"`);
      if (out.skipped.length > MAX_SKIPPED) names.push(`and ${out.skipped.length - MAX_SKIPPED} more`);
      parts.push(`Couldn't read ${names.join(', ')} — skipped.`);
    }
    if (out.unsavedCurrent) parts.push("The open workflow's last edits weren't saved yet.");
    setBulk({ ok: true, text: parts.join(' ') });
  }

  async function handleImportAllFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const out = importAllWorkflowsText(ctx, text);
    if (!out.ok && out.reason === 'format') {
      setBulk({ ok: false, text: out.message });
      return;
    }
    refresh(); // every other outcome touched storage, so the list may have grown
    if (!out.ok) {
      setBulk({ ok: false, text: describeError(out.error) });
      return;
    }
    const parts = [
      `Imported ${out.imported} workflow${out.imported === 1 ? '' : 's'}${
        out.renamed > 0 ? ` (${out.renamed} renamed to avoid a clash)` : ''
      }.`,
    ];
    if (out.skipped.length > 0) {
      const names = out.skipped.slice(0, MAX_SKIPPED).map((s) => s.name);
      if (out.skipped.length > MAX_SKIPPED) names.push(`and ${out.skipped.length - MAX_SKIPPED} more`);
      parts.push(`Skipped ${names.join(', ')}.`);
    }
    setBulk({ ok: true, text: parts.join(' ') });
  }

  return (
    <Dialog title="Workflows" onClose={onClose}>
      {!listed.ok && <p role="alert">{describeError(listed.error)}</p>}
      {error && (
        <p role="alert">
          {describeError(error.error)}
          {error.retry && ' Your latest changes couldn’t be saved. Switch anyway?'}
          {error.retry && (
            <button type="button" onClick={error.retry}>
              Switch anyway
            </button>
          )}
        </p>
      )}
      <ul className="workflows">
        {items.map((item) => {
          const current = item.id === currentId;
          const failed = error?.rowId === item.id && !error.retry;
          const isRenaming = renaming?.id === item.id;
          const rowBody = (
            <>
              {isRenaming ? (
                <input
                  className="workflows__name-input"
                  aria-label={`Rename ${item.name}`}
                  value={renaming.value}
                  autoFocus
                  onChange={(e) => setRenaming({ id: item.id, value: e.target.value })}
                />
              ) : (
                <span className="workflows__name">
                  {item.name}
                  {current && <em> (current)</em>}
                </span>
              )}
              <span className="workflows__time">{item.updatedAt ? new Date(item.updatedAt).toLocaleString() : ''}</span>
              {!current && (
                <button type="button" onClick={() => run((d) => openWorkflow(ctx, item.id, { discardUnsaved: d }), item.id)}>
                  Open
                </button>
              )}
              {current && (
                <button type="button" onClick={() => run((d) => duplicateWorkflow(ctx, { discardUnsaved: d }))}>
                  Duplicate
                </button>
              )}
              {isRenaming ? (
                <>
                  <button type="submit" disabled={!renaming.value.trim()}>
                    Save
                  </button>
                  <button type="button" onClick={() => setRenaming(undefined)}>
                    Cancel
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => setRenaming({ id: item.id, value: item.name })}>
                  Rename
                </button>
              )}
              {failed && raw?.ok && (
                <button type="button" onClick={() => persistence.download(raw.value, `${item.id}.raw.json`)}>
                  Download raw
                </button>
              )}
              {confirmDelete === item.id ? (
                <>
                  <span>Delete?</span>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDelete(undefined);
                      run(() => deleteWorkflow(ctx, item.id), undefined, false);
                    }}
                  >
                    Yes
                  </button>
                  <button type="button" onClick={() => setConfirmDelete(undefined)}>
                    No
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => setConfirmDelete(item.id)}>
                  Delete
                </button>
              )}
            </>
          );
          return (
            <li key={item.id}>
              {isRenaming ? (
                <form
                  className="workflows__rename-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const trimmed = renaming.value.trim();
                    if (!trimmed) return;
                    run(() => renameWorkflow(ctx, item.id, trimmed), item.id, false);
                    setRenaming(undefined);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.stopPropagation();
                      setRenaming(undefined);
                    }
                  }}
                >
                  {rowBody}
                </form>
              ) : (
                rowBody
              )}
            </li>
          );
        })}
      </ul>
      {exampleWorkflows.length > 0 && (
        <section aria-label="Examples">
          <h3>New from example</h3>
          <ul className="workflows">
            {exampleWorkflows.map((example) => (
              <li key={example.id}>
                <span className="workflows__name">
                  {example.name}
                  {example.description && <small className="workflows__desc">{example.description}</small>}
                </span>
                <button
                  type="button"
                  aria-label={`Use example ${example.name}`}
                  onClick={() => run((d) => createFromDefinition(ctx, example, { discardUnsaved: d }))}
                >
                  Use
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {bulk && <p role={bulk.ok ? 'status' : 'alert'}>{bulk.text}</p>}
      <div className="dialog__actions">
        <button type="button" onClick={() => run((d) => newWorkflow(ctx, { discardUnsaved: d }))}>
          New workflow
        </button>
        <button type="button" onClick={handleExportAll}>
          Export all
        </button>
        <button type="button" onClick={() => importAllInput.current?.click()}>
          Import all…
        </button>
        <input
          ref={importAllInput}
          type="file"
          accept=".json,application/json"
          hidden
          aria-label="Import all workflows file"
          onChange={(e) => void handleImportAllFile(e)}
        />
      </div>
    </Dialog>
  );
}
