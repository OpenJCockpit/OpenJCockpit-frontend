import { useCallback } from 'react';
import { useReactFlow } from '@xyflow/react';

import type { ValidationIssue } from '@openjcockpit/workflow-designer-core';
import { useWorkflowStoreApi } from '../../store';
import { focusTargetOf } from './problems';
import { useFocusNode } from '../shared/useFocusNode';

/** Returns a callback that selects an issue's node or edge and brings it into view. */
export function useFocusIssue(): (issue: ValidationIssue) => void {
  const workflowStore = useWorkflowStoreApi();
  const { fitView } = useReactFlow();
  const focusNode = useFocusNode();
  return useCallback(
    (issue) => {
      const { nodes, edges, selectEdges } = workflowStore.getState();
      const target = focusTargetOf(issue, edges);
      if (!target) return;
      const nodeIds = target.nodeIds.filter((id) => nodes.some((n) => n.id === id));
      if (!target.edgeId) {
        if (nodeIds.length > 0) focusNode(nodeIds[0]!);
        return;
      }
      selectEdges([target.edgeId]);
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      void fitView({
        nodes: nodeIds.map((id) => ({ id })),
        padding: 0.4,
        maxZoom: 1.2,
        duration: reduced ? 0 : 300,
      });
    },
    [workflowStore, fitView, focusNode],
  );
}
