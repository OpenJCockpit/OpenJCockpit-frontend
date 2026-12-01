import { useEffect, type RefObject } from 'react';

/**
 * Xyflow's own outer node wrapper (the focusable `role="group" tabIndex={0}` element, not this
 * component's own root) is what Tab reaches. A keydown fired while the wrapper has focus doesn't
 * bubble down into a descendant's `onKeyDown` — only up, out of the wrapper — so a handler on this
 * component's root never sees it. This attaches a native listener to the wrapper itself instead, and
 * fires `onEnter` only when the wrapper is the actual event target (not some focusable descendant,
 * e.g. an inline editor already open), matching the old `e.target === e.currentTarget` guard one
 * level up.
 */
export function useEnterToEdit(
  rootRef: RefObject<HTMLElement | null>,
  enabled: boolean,
  onEnter: () => void,
): void {
  useEffect(() => {
    if (!enabled) return;
    const wrapper = rootRef.current?.closest<HTMLElement>('.react-flow__node');
    if (!wrapper) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && e.target === wrapper) {
        e.preventDefault();
        onEnter();
      }
    };
    wrapper.addEventListener('keydown', onKeyDown);
    return () => wrapper.removeEventListener('keydown', onKeyDown);
  }, [rootRef, enabled, onEnter]);
}
