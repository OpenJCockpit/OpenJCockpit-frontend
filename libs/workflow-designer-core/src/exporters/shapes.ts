import { getNodeType, type Port, type WorkflowNode } from '../schema';

export type NodeShape = 'start' | 'end' | 'decision' | 'default';

/**
 * Classifies a node's shape for the diagram exporters, from `ports()` alone — never from the editor
 * registry (`registry/types.ts`), which is React-only. See exporters-spec.md's "Findings".
 */
export function classifyNode(node: WorkflowNode): NodeShape {
  const def = getNodeType(node.type);
  if (!def) return 'default'; // unknown type: no ports() to call, draw a plain box
  let ports: Port[];
  try {
    ports = def.ports(node.config);
  } catch {
    return 'default'; // config may be mid-invalid; never throw
  }
  // Checked in this order: a node that both lacks an `in` port and branches (none exist today) reads
  // as `decision` first — branching is the more visually useful fact.
  if (ports.some((p) => p.branch)) return 'decision';
  const hasIn = ports.some((p) => p.direction === 'in');
  const hasOut = ports.some((p) => p.direction === 'out');
  if (!hasIn) return 'start';
  if (!hasOut) return 'end';
  return 'default';
}

/** Reused verbatim from `src/index.css`'s `--annotation-bg`/`--annotation-fg` values. */
export const ANNOTATION_HEX: Record<string, { fill: string; fg: string }> = {
  yellow: { fill: '#f3d76b', fg: '#1c1a10' },
  blue: { fill: '#7fb2f0', fg: '#0f1a2b' },
  green: { fill: '#86d19a', fg: '#0f2216' },
  pink: { fill: '#f0a0c0', fg: '#2b0f1c' },
  grey: { fill: '#b8b8c2', fg: '#1a1a20' },
};
