import { useEffect, useRef } from 'react';
import { useUpdateNodeInternals } from '@xyflow/react';

import type { Port } from '@openjcockpit/workflow-designer-core';

/** Tells React Flow to re-measure handles when the port set changes (not on the first render). */
export function useSyncHandles(nodeId: string, ports: Port[]): void {
  const updateNodeInternals = useUpdateNodeInternals();
  const key = ports.map((p) => p.direction + ':' + p.id).join('|');
  const previous = useRef(key);

  useEffect(() => {
    if (previous.current === key) return;
    previous.current = key;
    updateNodeInternals(nodeId);
  }, [key, nodeId, updateNodeInternals]);
}
