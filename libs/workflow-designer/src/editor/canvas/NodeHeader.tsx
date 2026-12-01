import { useState } from 'react';

import type { Registry } from '../../registry';
import { selectNodeData, selectNodeType, useWorkflowStore, useWorkflowStoreApi } from '../../store';
import formStyles from '../../registry/forms/forms.module.scss';

const ID_RULE = 'Use lowercase letters, digits and underscores, starting with a letter.';

export default function NodeHeader({ nodeId, registry }: { nodeId: string; registry: Registry }) {
  const workflowStore = useWorkflowStoreApi();
  const type = useWorkflowStore(selectNodeType(nodeId));
  const data = useWorkflowStore(selectNodeData(nodeId));
  const entry = type === undefined ? undefined : registry.get(type);

  const [draft, setDraft] = useState(nodeId);
  const [error, setError] = useState<string>();

  if (!data) return null;

  // Each rename rewrites edges and references across the graph, so it commits on Enter or blur.
  const commitId = () => {
    if (draft === nodeId) return setError(undefined);
    const result = workflowStore.getState().renameNode(nodeId, draft);
    if (result.ok) return setError(undefined);
    if (result.reason === 'invalid-id') setError(ID_RULE);
    else if (result.reason === 'duplicate-id') setError('That id is used by another node.');
  };

  const idInput = 'node-id';
  return (
    <header>
      <div className={formStyles.typeBadge}>
        {entry && <span aria-hidden="true">{entry.icon} </span>}
        {entry?.def.label ?? type}
      </div>
      <div className={formStyles.field}>
        <label htmlFor={idInput}>Id</label>
        <input
          id={idInput}
          type="text"
          value={draft}
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${idInput}-hint${error ? ` ${idInput}-error` : ''}`}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitId}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitId();
            else if (e.key === 'Escape') {
              setDraft(nodeId);
              setError(undefined);
            }
          }}
        />
        <div
          id={`${idInput}-hint`}
          className={formStyles.hint}
        >{`Used in references as {{${nodeId}.field}}.`}</div>
        {error && (
          <div id={`${idInput}-error`} className={formStyles.error}>
            {error}
          </div>
        )}
      </div>
      <div className={formStyles.field}>
        <label htmlFor="node-label">Label</label>
        <input
          id="node-label"
          type="text"
          value={data.label ?? ''}
          placeholder={entry?.def.label ?? type}
          onChange={(e) =>
            workflowStore
              .getState()
              .updateNodeMeta(nodeId, { label: e.target.value === '' ? undefined : e.target.value })
          }
        />
      </div>
      {type !== 'input' && (
        <div className={formStyles.field}>
          <label htmlFor="node-join">Join</label>
          <select
            id="node-join"
            value={data.join}
            aria-describedby="node-join-hint"
            onChange={(e) =>
              workflowStore
                .getState()
                .updateNodeMeta(nodeId, { join: e.target.value as 'any' | 'all' })
            }
          >
            <option value="any">Any incoming edge</option>
            <option value="all">All incoming edges</option>
          </select>
          <div id="node-join-hint" className={formStyles.hint}>
            When several edges arrive, run after the first (any) or wait for all active ones.
          </div>
        </div>
      )}
    </header>
  );
}
