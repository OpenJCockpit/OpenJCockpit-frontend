import { memo, useMemo, type CSSProperties } from 'react';
import { Handle, Position, useNodeConnections, type NodeProps } from '@xyflow/react';

import type { WorkflowFlowNode } from '@openjcockpit/workflow-designer-core';
import type { Port } from '@openjcockpit/workflow-designer-core';
import { NodeBadge } from './NodeBadge';
import type { NodeMeta } from './meta';
import { useSyncHandles } from './useSyncHandles';

type BaseNodeProps = NodeProps<WorkflowFlowNode> & { meta: NodeMeta };

const summaryStyle: CSSProperties = {
  fontSize: 11,
  opacity: 0.7,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
};
const portLabelStyle: CSSProperties = {
  position: 'absolute',
  left: 12,
  top: '50%',
  transform: 'translateY(-50%)',
  fontSize: 9,
  whiteSpace: 'nowrap',
  pointerEvents: 'none',
};

function BaseNodeImpl({ id, data, meta }: BaseNodeProps) {
  const { def, icon, category, summary } = meta;

  const parsed = def.configSchema.safeParse(data.config);
  const config = parsed.success ? parsed.data : def.defaultConfig;
  const ports: Port[] = useMemo(() => def.ports(config), [def, config]);
  useSyncHandles(id, ports);

  const incoming = useNodeConnections({ id, handleType: 'target' });

  const inPorts = ports.filter((p) => p.direction === 'in');
  const outPorts = ports.filter((p) => p.direction === 'out');

  return (
    <div
      className="react-flow__node-default"
      data-category={category}
      style={{ position: 'relative', minWidth: 140 }}
    >
      {inPorts.map((p, i) => {
        const top = `${((i + 1) / (inPorts.length + 1)) * 100}%`;
        return (
          <Handle
            key={`in:${p.id}`}
            id={p.id}
            type="target"
            position={Position.Left}
            style={{ top }}
            aria-label={p.label ?? p.id}
          >
            {inPorts.length > 1 && <span style={portLabelStyle}>{p.label ?? p.id}</span>}
          </Handle>
        );
      })}
      <div>
        <span aria-hidden="true">{icon}</span> {data.label ?? def.label}
      </div>
      {summary(data.config) !== '' && <div style={summaryStyle}>{summary(data.config)}</div>}
      {data.join === 'all' && incoming.length > 1 && (
        <span style={{ fontSize: 9, fontWeight: 700 }}>ALL</span>
      )}
      <NodeBadge nodeId={id} />
      {outPorts.map((p, i) => {
        const top = `${((i + 1) / (outPorts.length + 1)) * 100}%`;
        return (
          <Handle
            key={`out:${p.id}`}
            id={p.id}
            type="source"
            position={Position.Right}
            className={p.branch ? 'branch-handle' : undefined}
            style={{ top }}
            aria-label={p.label ?? p.id}
          >
            {outPorts.length > 1 && <span style={portLabelStyle}>{p.label ?? p.id}</span>}
          </Handle>
        );
      })}
    </div>
  );
}

export const BaseNode = memo(BaseNodeImpl);
