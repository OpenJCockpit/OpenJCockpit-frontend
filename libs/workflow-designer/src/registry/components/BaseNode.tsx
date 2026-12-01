import { memo, useMemo } from 'react';
import { cssVars } from '@openjcockpit/ui';
import { Handle, Position, useNodeConnections, type NodeProps } from '@xyflow/react';

import type { WorkflowFlowNode } from '@openjcockpit/workflow-designer-core';
import type { Port } from '@openjcockpit/workflow-designer-core';
import { NodeBadge } from './NodeBadge';
import type { NodeMeta } from './meta';
import { useSyncHandles } from './useSyncHandles';
import styles from './BaseNode.module.scss';
import { nodeTypeLabel, portLabel } from '../../labels';

type BaseNodeProps = NodeProps<WorkflowFlowNode> & { meta: NodeMeta };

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
    <div className={styles.node} data-category={category}>
      {inPorts.map((p, i) => {
        const top = `${((i + 1) / (inPorts.length + 1)) * 100}%`;
        return (
          <Handle
            key={`in:${p.id}`}
            id={p.id}
            type="target"
            position={Position.Left}
            className={styles.handle}
            {...cssVars({ '--wfd-handle-top': top })}
            aria-label={portLabel(def.type, p.id, p.label ?? p.id)}
          >
            {inPorts.length > 1 && (
              <span className={styles.portLabel}>{portLabel(def.type, p.id, p.label ?? p.id)}</span>
            )}
          </Handle>
        );
      })}
      <div>
        <span aria-hidden="true">{icon}</span> {data.label ?? nodeTypeLabel(def.type, def.label)}
      </div>
      {summary(data.config) !== '' && <div className={styles.summary}>{summary(data.config)}</div>}
      {data.join === 'all' && incoming.length > 1 && <span className={styles.join}>ALL</span>}
      <NodeBadge nodeId={id} />
      {outPorts.map((p, i) => {
        const top = `${((i + 1) / (outPorts.length + 1)) * 100}%`;
        return (
          <Handle
            key={`out:${p.id}`}
            id={p.id}
            type="source"
            position={Position.Right}
            className={styles.handle}
            data-branch={p.branch ? 'true' : undefined}
            {...cssVars({ '--wfd-handle-top': top })}
            aria-label={portLabel(def.type, p.id, p.label ?? p.id)}
          >
            {outPorts.length > 1 && (
              <span className={styles.portLabel}>{portLabel(def.type, p.id, p.label ?? p.id)}</span>
            )}
          </Handle>
        );
      })}
    </div>
  );
}

export const BaseNode = memo(BaseNodeImpl);
