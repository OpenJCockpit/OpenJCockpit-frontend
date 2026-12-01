import { memo, useMemo } from 'react';
import { Handle, Position, useEdges, useInternalNode, type NodeProps } from '@xyflow/react';

import type { WorkflowFlowNode } from '@openjcockpit/workflow-designer-core';
import { NodeBadge } from './NodeBadge';

function UnknownNodeImpl({ id, type: renderedType, data }: NodeProps<WorkflowFlowNode>) {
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
    <div
      className="react-flow__node-default"
      data-category="unknown"
      style={{ position: 'relative', minWidth: 140, borderColor: '#f5a524' }}
    >
      {targets.map((h, i) => (
        <Handle
          key={`t:${h}`}
          id={h}
          type="target"
          position={Position.Left}
          style={{ top: `${((i + 1) / (targets.length + 1)) * 100}%` }}
        />
      ))}
      <NodeBadge nodeId={id} />
      <div>⚠ {type}</div>
      <div style={{ fontSize: 11, opacity: 0.7 }}>Unknown node type</div>
      <details style={{ fontSize: 10, textAlign: 'left' }}>
        <summary>config</summary>
        <pre style={{ margin: 0, maxWidth: 200, overflow: 'auto' }}>
          {JSON.stringify(data.config, null, 2)}
        </pre>
      </details>
      {sources.map((h, i) => (
        <Handle
          key={`s:${h}`}
          id={h}
          type="source"
          position={Position.Right}
          style={{ top: `${((i + 1) / (sources.length + 1)) * 100}%` }}
        />
      ))}
    </div>
  );
}

export const UnknownNode = memo(UnknownNodeImpl);
