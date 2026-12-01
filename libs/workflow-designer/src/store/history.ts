/** A generic capped past/future stack. Knows nothing about what it stores. */
export interface History<T> {
  /** Records the state before a change. Clears the redo stack. */
  push(entry: T): void;
  /** Pops the newest past entry, stashing `current` for redo. Undefined when there is nothing to undo. */
  undo(current: T): T | undefined;
  /** Pops the newest future entry, stashing `current` for undo. Undefined when there is nothing to redo. */
  redo(current: T): T | undefined;
  clear(): void;
  canUndo(): boolean;
  canRedo(): boolean;
}

export function createHistory<T>({ limit }: { limit: number }): History<T> {
  let past: T[] = [];
  let future: T[] = [];

  const capped = (stack: T[]) => {
    if (stack.length > limit) stack.splice(0, stack.length - limit);
  };

  return {
    push(entry) {
      past.push(entry);
      capped(past);
      future = [];
    },
    undo(current) {
      if (past.length === 0) return undefined;
      const entry = past.pop() as T;
      future.push(current);
      capped(future);
      return entry;
    },
    redo(current) {
      if (future.length === 0) return undefined;
      const entry = future.pop() as T;
      past.push(current);
      capped(past);
      return entry;
    },
    clear() {
      past = [];
      future = [];
    },
    canUndo: () => past.length > 0,
    canRedo: () => future.length > 0,
  };
}
