import { useCallback, useRef } from 'react';
import { useReactFlow } from '@xyflow/react';

import { useWorkflowStoreApi } from '../../store';
import { addEntry } from './addEntry';
import { snapPosition } from './grid';
import { useUiStore } from '../uiStore';

const STAGGER_PX = 20;
const STAGGER_CYCLE = 5;

/** Returns a function that adds a node (or note) of `type` (with optional initial `config`) near the centre of the visible canvas. Returns its id, or undefined for an unregistered type. */
export function useAddNodeAtCenter(): (
  type: string,
  config?: Record<string, unknown>,
) => string | undefined {
  const { screenToFlowPosition } = useReactFlow();
  const workflowStore = useWorkflowStoreApi();
  const added = useRef(0);

  return useCallback(
    (type: string, config?: Record<string, unknown>) => {
      const rect = document.querySelector('.react-flow')?.getBoundingClientRect();
      const centre = rect
        ? screenToFlowPosition({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 })
        : { x: 0, y: 0 };
      const offset = STAGGER_PX * (added.current++ % STAGGER_CYCLE);
      const position = snapPosition(
        { x: centre.x + offset, y: centre.y + offset },
        useUiStore.getState().snapToGrid,
      );
      return addEntry(workflowStore, type, position, config);
    },
    [screenToFlowPosition, workflowStore],
  );
}
