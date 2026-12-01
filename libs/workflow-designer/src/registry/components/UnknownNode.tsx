import { memo, useMemo } from 'react';
import { cssVars } from '@openjcockpit/ui';
import { Handle, Position, useEdges, useInternalNode, type NodeProps } from '@xyflow/react';

import type { WorkflowFlowNode } from '@openjcockpit/workflow-designer-core';
import { NodeBadge } from './NodeBadge';
import styles from './BaseNode.module.scss';
import { useTranslation } from '@openjcockpit/i18n';

function UnknownNodeImpl({ id, type: renderedType, data }: NodeProps<WorkflowFlowNode>) {
  const { t } = useTranslation('workflowDesigner');
  // React Flow passes 'default' as the type when it falls back, so read the stored one.
  const type = useInternalNode(id)?.type ?? renderedType;
  const edges = useEdges();
  const { targets, sources } = useMemo(() => {
    const targets = new Set(['in']);
    const sources = new Set(['out']);
    for (const e of edges) {
      if (e.target === id) targets.add(e.targetHandle ?? 'in');
      if (e.source === id) sources.add(e.sourceHandle ?? 'out');
    }
    return { targets: [...targets], sources: [...sources] };
  }, [edges, id]);

  return (
    <div className={styles.node} data-category="unknown">
      {targets.map((h, i) => (
        <Handle
          key={`t:${h}`}
          id={h}
          type="target"
          position={Position.Left}
          className={styles.handle}
          {...cssVars({ '--wfd-handle-top': `${((i + 1) / (targets.length + 1)) * 100}%` })}
        />
      ))}
      <NodeBadge nodeId={id} />
      <div>⚠ {type}</div>
      <div className={styles.unknownNote}>{t('unknown.note')}</div>
      <details className={styles.config}>
        <summary>{t('unknown.config')}</summary>
        <pre>{JSON.stringify(data.config, null, 2)}</pre>
      </details>
      {sources.map((h, i) => (
        <Handle
          key={`s:${h}`}
          id={h}
          type="source"
          position={Position.Right}
          className={styles.handle}
          {...cssVars({ '--wfd-handle-top': `${((i + 1) / (sources.length + 1)) * 100}%` })}
        />
      ))}
    </div>
  );
}

export const UnknownNode = memo(UnknownNodeImpl);
