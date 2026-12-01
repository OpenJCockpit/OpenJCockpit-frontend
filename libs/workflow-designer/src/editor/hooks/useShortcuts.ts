import { useEffect, useRef } from 'react';
import { useReactFlow } from '@xyflow/react';

import { workflowStore } from '../../store';
import { memoryClipboard, parseFragment } from '../canvas/clipboard';
import { useEditorActions } from './useEditorActions';
import { useHistoryActions } from './useHistoryActions';
import { usePersistence } from '../shared/persistenceContext';
import { isMac } from '../shared/shortcuts';
import { useUiStore } from '../uiStore';

export { duplicateSelection } from './useEditorActions';

function isTextField(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])') !== null;
}

// Modal only: a non-modal popover (the node badge's) must not switch shortcuts off.
const dialogOpen = () => document.querySelector('[role="dialog"]:not([aria-modal="false"])') !== null;

/** One document-level listener for keyboard shortcuts plus the copy, cut and paste events. Mount once, inside ReactFlowProvider. */
export function useShortcuts() {
  const { screenToFlowPosition } = useReactFlow();
  const actions = useEditorActions();
  const persistence = usePersistence();
  const history = useHistoryActions();
  const pointer = useRef<{ x: number; y: number } | undefined>();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return;
      const mod = (isMac() ? e.metaKey : e.ctrlKey) && !e.altKey;
      const key = e.key.toLowerCase();

      if (mod && key === 's') {
        e.preventDefault();
        persistence?.autosave.flush({ force: true });
        return;
      }
      // Works from inside text fields, but never opens on top of another dialog (it toggles itself off).
      if (mod && !e.shiftKey && key === 'k') {
        const ui = useUiStore.getState();
        if (ui.searchOpen || !dialogOpen()) {
          e.preventDefault();
          ui.setSearchOpen(!ui.searchOpen);
        }
        return;
      }
      if (mod && key === 'z' && !dialogOpen()) {
        const state = workflowStore.getState();
        const redo = e.shiftKey;
        if (redo ? state.canRedo : state.canUndo) {
          e.preventDefault();
          (redo ? history.redo : history.undo)();
        }
        return;
      }
      if (!isMac() && e.ctrlKey && !e.altKey && !e.shiftKey && key === 'y' && !dialogOpen()) {
        if (workflowStore.getState().canRedo) {
          e.preventDefault();
          history.redo();
        }
        return;
      }
      if (isTextField(e.target) || dialogOpen()) return;

      const state = workflowStore.getState();
      if (mod && key === 'a') {
        e.preventDefault();
        actions.selectAll();
      } else if (mod && key === 'g') {
        e.preventDefault();
        if (e.shiftKey) actions.ungroupSelection();
        else actions.groupSelection();
      } else if (mod && key === 'd') {
        e.preventDefault();
        actions.duplicate();
      } else if (!mod && !e.metaKey && !e.ctrlKey && !e.altKey && key === 'escape') {
        if (state.nodes.some((n) => n.selected) || state.edges.some((n) => n.selected)) {
          e.preventDefault();
          state.clearSelection();
        }
      } else if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key === '?') {
        e.preventDefault();
        useUiStore.getState().setShortcutsOpen(true);
      } else if (!e.metaKey && !e.ctrlKey && !e.altKey && e.shiftKey && key === 'l') {
        e.preventDefault();
        actions.autoLayout();
      } else if (!e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey && key === 'f') {
        e.preventDefault();
        actions.fitView();
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      pointer.current = e.target instanceof Element && e.target.closest('.react-flow') ? { x: e.clientX, y: e.clientY } : undefined;
    };

    // Clipboard events rather than keydown: no permission prompt, and text fields keep their normal behaviour.
    const clipboardBlocked = (e: ClipboardEvent) => isTextField(e.target) || dialogOpen() || !!window.getSelection()?.toString();

    const copy = (e: ClipboardEvent, cut: boolean) => {
      if (clipboardBlocked(e)) return;
      // Preventing default only when something was copied keeps the browser's own behaviour otherwise.
      if (cut ? actions.cut(e.clipboardData) : actions.copy(e.clipboardData)) e.preventDefault();
    };
    const onCopy = (e: ClipboardEvent) => copy(e, false);
    const onCut = (e: ClipboardEvent) => copy(e, true);

    const onPaste = (e: ClipboardEvent) => {
      if (isTextField(e.target) || dialogOpen()) return;
      const text = e.clipboardData?.getData('text/plain') ?? '';
      const fragment = parseFragment(text) ?? memoryClipboard.get();
      if (!fragment || fragment.nodes.length === 0) return;
      e.preventDefault();
      actions.pasteFragment(fragment, pointer.current ? screenToFlowPosition(pointer.current) : undefined);
    };

    // Leaving a field ends its typing run, so the next edit is a new undo step.
    const onFocusOut = () => workflowStore.getState().endCoalescing();

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('focusout', onFocusOut);
    document.addEventListener('pointermove', onPointerMove);
    document.addEventListener('copy', onCopy);
    document.addEventListener('cut', onCut);
    document.addEventListener('paste', onPaste);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('focusout', onFocusOut);
      document.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('copy', onCopy);
      document.removeEventListener('cut', onCut);
      document.removeEventListener('paste', onPaste);
    };
  }, [actions, screenToFlowPosition, persistence, history]);
}
