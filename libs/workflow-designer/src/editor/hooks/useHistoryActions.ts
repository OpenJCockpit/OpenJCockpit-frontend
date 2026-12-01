import { useCallback } from 'react';
import { useReactFlow } from '@xyflow/react';

import { useWorkflowStoreApi } from '../../store';
import { useUiStore } from '../uiStore';
import { countLabel, tr } from '../../labels';

const plural = (n: number) => countLabel('node', n, `${n} node${n === 1 ? '' : 's'}`);

/** Undo and redo, plus a camera nudge when the restored nodes are off-screen. */
export function useHistoryActions() {
  const workflowStore = useWorkflowStoreApi();
  const rf = useReactFlow();

  const reveal = useCallback(
    (changed: string[]) => {
      const present = new Set(workflowStore.getState().nodes.map((n) => n.id));
      const ids = changed.filter((id) => present.has(id));
      if (ids.length === 0) return;
      const container = document.querySelector('.react-flow')?.getBoundingClientRect();
      const { x, y, zoom } = rf.getViewport();
      if (container) {
        const b = rf.getNodesBounds(ids);
        const visible =
          b.x >= -x / zoom &&
          b.y >= -y / zoom &&
          b.x + b.width <= (-x + container.width) / zoom &&
          b.y + b.height <= (-y + container.height) / zoom;
        if (visible) return;
      }
      void rf.fitView({
        nodes: ids.map((id) => ({ id })),
        padding: 0.3,
        duration: 200,
        maxZoom: zoom,
      });
    },
    [workflowStore, rf],
  );

  const undo = useCallback(() => {
    const ids = workflowStore.getState().undo();
    reveal(ids);
    if (ids.length > 0) {
      useUiStore
        .getState()
        .showNotice(tr('notices.undid', 'Undid change to {{what}}', { what: plural(ids.length) }));
    }
  }, [workflowStore, reveal]);
  const redo = useCallback(() => {
    const ids = workflowStore.getState().redo();
    reveal(ids);
    if (ids.length > 0) {
      useUiStore
        .getState()
        .showNotice(tr('notices.redid', 'Redid change to {{what}}', { what: plural(ids.length) }));
    }
  }, [workflowStore, reveal]);
  return { undo, redo };
}
