import { useCallback, useState } from 'react';
import { useReactFlow } from '@xyflow/react';

import { absolutePosition, isWorkflowNode } from '@openjcockpit/workflow-designer-core';
import {
  computeLayout,
  DEFAULT_NODE_SIZE,
  type LayoutInput,
} from '@openjcockpit/workflow-designer-core/layout';
import { registry } from '../../registry';
import { useWorkflowStoreApi, type WorkflowStoreApi } from '../../store';
import { FIT_VIEW_OPTIONS } from '../canvas/fitView';
import { snapPosition } from '../canvas/grid';
import { useUiStore } from '../uiStore';
import { tr } from '../../labels';

const FALLBACK_PORTS = { inPorts: ['in'], outPorts: ['out'] };

function buildInput(workflowStore: WorkflowStoreApi): LayoutInput {
  const { nodes, edges } = workflowStore.getState();
  return {
    nodes: nodes.filter(isWorkflowNode).map((n) => {
      const def = registry.get(n.type ?? '')?.def;
      let ports = FALLBACK_PORTS;
      if (def) {
        const parsed = def.configSchema.safeParse(n.data.config);
        const all = def.ports(parsed.success ? parsed.data : def.defaultConfig);
        ports = {
          inPorts: all.filter((p) => p.direction === 'in').map((p) => p.id),
          outPorts: all.filter((p) => p.direction === 'out').map((p) => p.id),
        };
      }
      return {
        id: n.id,
        width: n.measured?.width ?? DEFAULT_NODE_SIZE.width,
        height: n.measured?.height ?? DEFAULT_NODE_SIZE.height,
        ...ports,
      };
    }),
    edges: edges.map((e) => ({
      id: e.id,
      source: e.source,
      sourceHandle: e.sourceHandle,
      target: e.target,
      targetHandle: e.targetHandle,
    })),
  };
}

/**
 * Arranges the graph left to right as one undo step, then fits the view. Resolves false when layout
 * fails (also reported through `uiStore.layoutError`), true otherwise, including a discarded stale result.
 */
export function useAutoLayout() {
  const workflowStore = useWorkflowStoreApi();
  const { fitView } = useReactFlow();
  const [isLaying, setIsLaying] = useState(false);

  const runAutoLayout = useCallback(async (): Promise<boolean> => {
    const before = workflowStore.getState();
    const laidOut = before.nodes.filter(isWorkflowNode);
    if (laidOut.length === 0) return true;
    setIsLaying(true);
    useUiStore.getState().setLayoutError(undefined);
    try {
      const positions = await computeLayout(buildInput(workflowStore));
      const after = workflowStore.getState();
      if (after.nodes !== before.nodes || after.edges !== before.edges) return true; // edited meanwhile: stale

      const snap = useUiStore.getState().snapToGrid;
      // Positions are absolute here; the store converts them for nodes inside a group.
      const absolute = laidOut.map((n) => absolutePosition(n, before.nodes));
      const origin = {
        x: Math.min(...absolute.map((p) => p.x)),
        y: Math.min(...absolute.map((p) => p.y)),
      };
      const anchor = snapPosition(origin, snap);
      const placed: Record<string, { x: number; y: number }> = {};
      for (const [id, p] of Object.entries(positions)) {
        placed[id] = snapPosition({ x: p.x + anchor.x, y: p.y + anchor.y }, snap);
      }
      after.applyLayout(placed);
      requestAnimationFrame(() => void fitView({ ...FIT_VIEW_OPTIONS, duration: 0 }));
      return true;
    } catch {
      useUiStore
        .getState()
        .setLayoutError(tr('notices.layoutFailed', "Couldn't arrange the graph."));
      return false;
    } finally {
      setIsLaying(false);
    }
  }, [workflowStore, fitView]);

  return { runAutoLayout, isLaying };
}
