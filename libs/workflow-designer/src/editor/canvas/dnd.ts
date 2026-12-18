export const NODE_TYPE_MIME = 'application/x-workflow-node-type';

export interface DraggedEntry {
  type: string;
  variant?: string;
}

export function setDraggedEntry(dt: DataTransfer, entry: DraggedEntry): void {
  dt.setData(NODE_TYPE_MIME, JSON.stringify(entry));
  dt.effectAllowed = 'move';
}

/** Malformed or empty payloads give `undefined`, never a throw. */
export function getDraggedEntry(dt: DataTransfer): DraggedEntry | undefined {
  const raw = dt.getData(NODE_TYPE_MIME);
  if (!raw) return undefined;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return undefined;
    const { type, variant } = parsed as Record<string, unknown>;
    if (typeof type !== 'string' || !type) return undefined;
    return typeof variant === 'string' ? { type, variant } : { type };
  } catch {
    return undefined;
  }
}
