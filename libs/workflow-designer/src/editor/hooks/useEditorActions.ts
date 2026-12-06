import { useCallback, useMemo, useRef } from 'react';
import { useReactFlow, type XYPosition } from '@xyflow/react';

import {
  isAnnotationNode,
  isGroupNode,
  isWorkflowNode,
} from '@openjcockpit/workflow-designer-core';
import { FIT_VIEW_OPTIONS } from '../canvas/fitView';
import { registry } from '../../registry';
import {
  selectSelectedFragment,
  type GraphFragment,
  type WorkflowStoreApi,
  useWorkflowStoreApi,
} from '../../store';
import { fragmentOrigin, memoryClipboard, serializeFragment } from '../canvas/clipboard';
import { GRID_SIZE, snapPosition } from '../canvas/grid';
import { useAutoLayout } from '../shared/useAutoLayout';
import { focusNodeElement } from '../shared/useFocusNode';
import { useUiStore } from '../uiStore';
import { countLabel, nodeTypeLabel, tr } from '../../labels';

const DUPLICATE_OFFSET = { x: GRID_SIZE * 2, y: GRID_SIZE * 2 };
const PASTE_STAGGER = 32;

const plural = (n: number, noun: 'node' | 'edge') =>
  countLabel(noun, n, `${n} ${noun}${n === 1 ? '' : 's'}`);

/** What a freshly added node reads as in "Added …": its type's label, or "note"/"group" for an annotation. */
function typeLabelOf(workflowStore: WorkflowStoreApi, id: string): string {
  const n = workflowStore.getState().nodes.find((node) => node.id === id);
  if (!n) return tr('words.node', 'node');
  if (isAnnotationNode(n)) {
    return n.data.annotation.kind === 'group'
      ? tr('words.group', 'group')
      : tr('words.note', 'note');
  }
  const entry = registry.get(n.type ?? '');
  return entry ? nodeTypeLabel(entry.def.type, entry.def.label) : (n.type ?? 'node');
}

/** Announces nodes just added: the single node's type when there's one, a count otherwise. */
function announceAdded(workflowStore: WorkflowStoreApi, ids: string[]) {
  if (ids.length === 0) return;
  useUiStore.getState().showNotice(
    tr('notices.added', 'Added {{what}}', {
      what: ids.length === 1 ? typeLabelOf(workflowStore, ids[0]!) : plural(ids.length, 'node'),
    }),
  );
}

/** Duplicates the selection, leaving DOM focus on the first new node. Exposed for the inspector button. */
export function duplicateSelection(workflowStore: WorkflowStoreApi): string[] {
  const fragment = selectSelectedFragment(workflowStore.getState());
  if (fragment.nodes.length === 0) return [];
  const ids = workflowStore.getState().insertFragment(fragment, DUPLICATE_OFFSET);
  if (ids[0]) focusNodeElement(ids[0]);
  announceAdded(workflowStore, ids);
  return ids;
}

export interface EditorActions {
  duplicate(): void;
  /** Copies the selection. `data` is a clipboard event's payload, which the shortcut fills so the copy reaches the system clipboard. Returns false when nothing is selected. */
  copy(data?: DataTransfer | null): boolean;
  cut(data?: DataTransfer | null): boolean;
  /** Pastes the in-app clipboard, anchored at `at` (flow coordinates) or the canvas centre. */
  paste(at?: XYPosition): void;
  /** Pastes a fragment, e.g. one parsed from the system clipboard. Repeated pastes of the same fragment stagger. */
  pasteFragment(fragment: GraphFragment, at?: XYPosition): void;
  deleteSelection(): void;
  selectAll(): void;
  fitView(): void;
  autoLayout(): void;
  /** Adds a note at `at` (flow coordinates) or the canvas centre. */
  addNote(at?: XYPosition): void;
  /** Wraps the selected nodes in a group. No-op with fewer than two. */
  groupSelection(): void;
  /** Removes the selected groups, keeping their members. */
  ungroupSelection(): void;
}

/** The editor's selection and canvas actions, shared by keyboard shortcuts and the context menu. Mount inside ReactFlowProvider. */
export function useEditorActions(): EditorActions {
  const workflowStore = useWorkflowStoreApi();
  const { fitView, screenToFlowPosition } = useReactFlow();
  const { runAutoLayout } = useAutoLayout();
  const pasted = useRef({ key: '', count: 0 });

  const copy = useCallback(
    (data?: DataTransfer | null, cut = false) => {
      const fragment = selectSelectedFragment(workflowStore.getState());
      if (fragment.nodes.length === 0) return false;
      memoryClipboard.set(fragment);
      if (data) data.setData('text/plain', serializeFragment(fragment));
      else void navigator.clipboard?.writeText(serializeFragment(fragment)).catch(() => {}); // best effort: the in-app clipboard already has it
      if (cut) workflowStore.getState().removeNodes(fragment.nodes.map((n) => n.id));
      return true;
    },
    [workflowStore],
  );

  const pasteFragment = useCallback(
    (fragment: GraphFragment, at?: XYPosition) => {
      if (fragment.nodes.length === 0) return;
      const key = serializeFragment(fragment);
      pasted.current = { key, count: pasted.current.key === key ? pasted.current.count + 1 : 0 };
      const stagger = pasted.current.count * PASTE_STAGGER;

      let target = at;
      if (!target) {
        const rect = document.querySelector('.react-flow')?.getBoundingClientRect();
        target = rect
          ? screenToFlowPosition({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 })
          : { x: 0, y: 0 };
      }
      const origin = fragmentOrigin(fragment);
      const snapped = snapPosition(
        { x: target.x + stagger, y: target.y + stagger },
        useUiStore.getState().snapToGrid,
      );
      const ids = workflowStore
        .getState()
        .insertFragment(fragment, { x: snapped.x - origin.x, y: snapped.y - origin.y });
      if (ids[0]) focusNodeElement(ids[0]);
      announceAdded(workflowStore, ids);
    },
    [workflowStore, screenToFlowPosition],
  );

  return useMemo(
    () => ({
      duplicate: () => void duplicateSelection(workflowStore),
      copy: (data) => copy(data),
      cut: (data) => copy(data, true),
      paste: (at) => {
        const fragment = memoryClipboard.get();
        if (fragment) pasteFragment(fragment, at);
      },
      pasteFragment,
      deleteSelection: () => {
        const { nodes, edges, removeNodes, removeEdges } = workflowStore.getState();
        const nodeIds = nodes.filter((n) => n.selected).map((n) => n.id);
        const edgeIds = edges.filter((e) => e.selected).map((e) => e.id);
        // Same tick, so undo restores both at once.
        if (nodeIds.length > 0) removeNodes(nodeIds);
        if (edgeIds.length > 0) removeEdges(edgeIds);
        const parts = [
          nodeIds.length > 0 && plural(nodeIds.length, 'node'),
          edgeIds.length > 0 && plural(edgeIds.length, 'edge'),
        ].filter((p): p is string => !!p);
        if (parts.length > 0) {
          useUiStore
            .getState()
            .showNotice(tr('notices.deleted', 'Deleted {{what}}', { what: parts.join(', ') }));
        }
      },
      selectAll: () => workflowStore.getState().selectAllNodes(),
      fitView: () => void fitView({ ...FIT_VIEW_OPTIONS, duration: 200 }),
      // Only this user-invoked call announces: the import flow's own silent fallback layout (for a
      // file with no saved positions) uses `useAutoLayout` directly and should stay quiet. Nothing to
      // lay out is a no-op, not worth an announcement.
      autoLayout: () => {
        if (!workflowStore.getState().nodes.some(isWorkflowNode)) return;
        void runAutoLayout().then((ok) => {
          if (ok) {
            useUiStore.getState().showNotice(tr('notices.layoutApplied', 'Auto-layout applied'));
          }
        });
      },
      addNote: (at) => {
        let target = at;
        if (!target) {
          const rect = document.querySelector('.react-flow')?.getBoundingClientRect();
          target = rect
            ? screenToFlowPosition({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 })
            : { x: 0, y: 0 };
        }
        const id = workflowStore
          .getState()
          .addNote(snapPosition(target, useUiStore.getState().snapToGrid));
        focusNodeElement(id);
        announceAdded(workflowStore, [id]);
      },
      groupSelection: () => {
        const { nodes, groupNodes } = workflowStore.getState();
        groupNodes(nodes.filter((n) => n.selected).map((n) => n.id));
      },
      ungroupSelection: () => {
        const { nodes, ungroup } = workflowStore.getState();
        for (const n of nodes) if (n.selected && isGroupNode(n)) ungroup(n.id);
      },
    }),
    [workflowStore, copy, pasteFragment, fitView, runAutoLayout, screenToFlowPosition],
  );
}
