import { useMemo } from 'react';

import { registry as defaultRegistry, useNodeIssues, type Registry } from '../../registry';
import { ReferenceContext } from '../../registry/forms/fields/ReferenceContext';
import { isWorkflowNode } from '@openjcockpit/workflow-designer-core';
import { mergeConfigPatch } from '../../registry/forms/patch';
import {
  IssuesProvider,
  selectEdges,
  selectNodeData,
  selectNodes,
  selectNodeType,
  selectSelectedCount,
  sameGraphNodes,
  selectAnnotationData,
  selectSelectedNodeId,
  useWorkflowStore,
  useWorkflowStoreApi,
} from '../../store';
import FloatingCard from '../shared/FloatingCard';
import JsonConfigForm from './JsonConfigForm';
import NodeHeader from '../canvas/NodeHeader';
import { buildCompletionContext } from '../../registry/forms/fields/referenceCompletion';
import { duplicateSelection } from '../hooks/useShortcuts';
import styles from './Inspector.module.scss';
import formStyles from '../../registry/forms/forms.module.scss';
import { issueMessage } from '../../messages';
import { useTranslation } from '@openjcockpit/i18n';
import { annotationLabel } from '../../labels';

export default function Inspector({ registry = defaultRegistry }: { registry?: Registry }) {
  const { t } = useTranslation('workflowDesigner');
  const nodeId = useWorkflowStore(selectSelectedNodeId);
  const count = useWorkflowStore(selectSelectedCount);

  return (
    <FloatingCard className={styles.card} label={t('inspector.title')} side="right">
      <div className={styles.inspector}>
        {nodeId === undefined ? (
          <p className={formStyles.hint}>{t('inspector.selection', { count })}</p>
        ) : (
          <IssuesProvider>
            <InspectorBody key={nodeId} nodeId={nodeId} registry={registry} />
          </IssuesProvider>
        )}
      </div>
    </FloatingCard>
  );
}

function InspectorBody({ nodeId, registry }: { nodeId: string; registry: Registry }) {
  const { t } = useTranslation('workflowDesigner');
  const workflowStore = useWorkflowStoreApi();
  const type = useWorkflowStore(selectNodeType(nodeId));
  const data = useWorkflowStore(selectNodeData(nodeId));
  const annotation = useWorkflowStore(selectAnnotationData(nodeId))?.annotation;
  const issues = useNodeIssues(nodeId);
  const nodes = useWorkflowStore(selectNodes, sameGraphNodes);
  const edges = useWorkflowStore(selectEdges);
  const variables = useWorkflowStore((s) => s.variables);
  // Recomputed on every store change, so autocomplete never offers a renamed or deleted id.
  const references = useMemo(
    () => ({
      completion: buildCompletionContext({ nodes, edges, variables }, nodeId),
      endTypingRun: () => workflowStore.getState().endCoalescing(),
    }),
    [workflowStore, nodes, edges, variables, nodeId],
  );
  if (annotation) {
    const entry = registry.getAnnotation(annotation.kind);
    const Form = entry?.form;
    return (
      <>
        {annotation.kind === 'note' ? (
          <button
            type="button"
            className={styles.duplicate}
            onClick={() => duplicateSelection(workflowStore)}
          >
            {t('inspector.duplicate')}
          </button>
        ) : (
          <button
            type="button"
            className={styles.duplicate}
            onClick={() => workflowStore.getState().ungroup(nodeId)}
          >
            {t('inspector.ungroup')}
          </button>
        )}
        <header>
          <div className={formStyles.typeBadge}>
            <span aria-hidden="true">{entry?.icon} </span>
            {entry ? annotationLabel(annotation.kind, entry.label) : annotation.kind}
          </div>
        </header>
        {Form && (
          <Form
            annotation={annotation}
            onChange={(patch) => workflowStore.getState().updateAnnotation(nodeId, patch)}
          />
        )}
      </>
    );
  }
  if (!data || type === undefined) return null;

  const entry = registry.get(type);
  const parsed = entry?.def.configSchema.safeParse(data.config);
  const Form = entry?.form;

  return (
    <>
      <button
        type="button"
        className={styles.duplicate}
        onClick={() => duplicateSelection(workflowStore)}
      >
        {t('inspector.duplicate')}
      </button>
      <NodeHeader nodeId={nodeId} registry={registry} />
      {issues.length > 0 && (
        <section aria-label={t('inspector.problems')} className={styles.issues}>
          <ul>
            {issues.map((issue, i) => (
              <li key={i}>
                <strong>{t(`level.${issue.level}`)}</strong> {issueMessage(t, issue)}
              </li>
            ))}
          </ul>
        </section>
      )}
      {Form && parsed?.success ? (
        <ReferenceContext.Provider value={references}>
          <Form
            nodeId={nodeId}
            config={parsed.data}
            issues={issues}
            onChange={(patch) => {
              const node = workflowStore.getState().nodes.find((n) => n.id === nodeId);
              const raw = node && isWorkflowNode(node) ? node.data.config : undefined;
              if (raw) {
                workflowStore.getState().updateNodeConfig(nodeId, mergeConfigPatch(raw, patch));
              }
            }}
          />
        </ReferenceContext.Provider>
      ) : (
        <JsonConfigForm
          nodeId={nodeId}
          type={type}
          config={data.config}
          entry={entry}
          problems={
            parsed && !parsed.success
              ? parsed.error.issues.map((i) => `${i.path.join('.') || 'config'}: ${i.message}`)
              : []
          }
        />
      )}
    </>
  );
}
