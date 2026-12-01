import { useCallback } from 'react';
import { useReactFlow } from '@xyflow/react';

import { useWorkflowStoreApi } from '../../store';

/**
 * Moves DOM focus onto a node already rendered on the canvas, so the next Tab/Delete/context-menu
 * acts on it. Deferred a frame so React Flow's own render (and any state-driven mount) has painted
 * first. Silently does nothing for a node not (yet, or no longer) in the DOM.
 */
export function focusNodeElement(id: string): void {
  requestAnimationFrame(() =>
    document.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(id)}"]`)?.focus(),
  );
}

/** Returns a callback that selects only the given node and brings it into view. Unknown ids do nothing. */
export function useFocusNode(): (id: string) => void {
  const workflowStore = useWorkflowStoreApi();
  const { fitView } = useReactFlow();
  return useCallback(
    (id) => {
      const { nodes, selectNodes } = workflowStore.getState();
      if (!nodes.some((n) => n.id === id)) return;
      selectNodes([id]);
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      void fitView({ nodes: [{ id }], padding: 0.4, maxZoom: 1.2, duration: reduced ? 0 : 300 });
    },
    [workflowStore, fitView],
  );
}
