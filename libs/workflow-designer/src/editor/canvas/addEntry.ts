import type { XYPosition } from '@xyflow/react';

import { registry } from '../../registry';
import type { WorkflowStoreApi } from '../../store';
import { useUiStore } from '../uiStore';

/** Adds a palette entry at `position`: a note for an annotation kind, a workflow node otherwise. Announces what was added. */
export function addEntry(
  workflowStore: WorkflowStoreApi,
  type: string,
  position: XYPosition,
  config?: Record<string, unknown>,
): string | undefined {
  const store = workflowStore.getState();
  const annotation = registry.getAnnotation(type);
  if (annotation?.palette) {
    if (type !== 'note') return undefined;
    const id = store.addNote(position);
    useUiStore.getState().showNotice(`Added ${annotation.label}`);
    return id;
  }
  const id = store.addNode(type, position, config);
  if (id !== undefined) {
    useUiStore.getState().showNotice(`Added ${registry.get(type)?.def.label ?? type}`);
  }
  return id;
}
