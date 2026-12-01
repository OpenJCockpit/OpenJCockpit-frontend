import { useState } from 'react';

import type { Registry } from '../../registry';
import { selectNodeData, selectNodeType, useWorkflowStore, useWorkflowStoreApi } from '../../store';
import formStyles from '../../registry/forms/forms.module.scss';
import { useTranslation } from '@openjcockpit/i18n';
import { nodeTypeLabel } from '../../labels';

export default function NodeHeader({ nodeId, registry }: { nodeId: string; registry: Registry }) {
  const { t } = useTranslation('workflowDesigner');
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
    if (result.reason === 'invalid-id') setError(t('nodeHeader.idRule'));
    else if (result.reason === 'duplicate-id') setError(t('nodeHeader.idDuplicate'));
  };

  const idInput = 'node-id';
  return (
    <header>
      <div className={formStyles.typeBadge}>
        {entry && <span aria-hidden="true">{entry.icon} </span>}
        {entry ? nodeTypeLabel(entry.def.type, entry.def.label) : type}
      </div>
      <div className={formStyles.field}>
        <label htmlFor={idInput}>{t('nodeHeader.id')}</label>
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
        <div id={`${idInput}-hint`} className={formStyles.hint}>
          {t('nodeHeader.idHint', { reference: `{{${nodeId}.field}}` })}
        </div>
        {error && (
          <div id={`${idInput}-error`} className={formStyles.error}>
            {error}
          </div>
        )}
      </div>
      <div className={formStyles.field}>
        <label htmlFor="node-label">{t('nodeHeader.label')}</label>
        <input
          id="node-label"
          type="text"
          value={data.label ?? ''}
          placeholder={entry ? nodeTypeLabel(entry.def.type, entry.def.label) : type}
          onChange={(e) =>
            workflowStore
              .getState()
              .updateNodeMeta(nodeId, { label: e.target.value === '' ? undefined : e.target.value })
          }
        />
      </div>
      {type !== 'input' && (
        <div className={formStyles.field}>
          <label htmlFor="node-join">{t('nodeHeader.join')}</label>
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
            <option value="any">{t('nodeHeader.joinAny')}</option>
            <option value="all">{t('nodeHeader.joinAll')}</option>
          </select>
          <div id="node-join-hint" className={formStyles.hint}>
            {t('nodeHeader.joinHint')}
          </div>
        </div>
      )}
    </header>
  );
}
