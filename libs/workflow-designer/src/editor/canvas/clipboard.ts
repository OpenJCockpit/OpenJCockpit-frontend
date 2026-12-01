import { z } from 'zod';

import type { GraphFragment } from '../../store';

const KIND = 'workflow-graph-designer/fragment';
export const MAX_FRAGMENT_NODES = 500;

const Position = z.object({ x: z.number().finite(), y: z.number().finite() });

const FragmentSchema = z.object({
  kind: z.literal(KIND),
  version: z.literal(1),
  nodes: z.array(
    z.object({
      id: z.string(),
      type: z.string(),
      position: Position,
      data: z.object({
        label: z.string().optional(),
        config: z.record(z.string(), z.unknown()),
        join: z.enum(['any', 'all']),
      }),
    })
  ),
  edges: z.array(
    z.object({
      source: z.string(),
      sourceHandle: z.string().nullish(),
      target: z.string(),
      targetHandle: z.string().nullish(),
      label: z.string().optional(),
    })
  ),
});

export function serializeFragment(fragment: GraphFragment): string {
  return JSON.stringify({ kind: KIND, version: 1, nodes: fragment.nodes, edges: fragment.edges });
}

/** Parses clipboard text. Returns undefined for anything that is not a valid, non-empty, reasonably sized fragment. */
export function parseFragment(text: string): GraphFragment | undefined {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return undefined;
  }
  const parsed = FragmentSchema.safeParse(json);
  if (!parsed.success) return undefined;
  const { nodes, edges } = parsed.data;
  if (nodes.length === 0 || nodes.length > MAX_FRAGMENT_NODES) return undefined;
  return { nodes, edges } as GraphFragment;
}

let memory: GraphFragment | undefined;

/** Fallback for when the system clipboard is unavailable or denied. */
export const memoryClipboard = {
  get: () => memory,
  set: (fragment: GraphFragment | undefined) => {
    memory = fragment;
  },
};

/** Top-left corner of a fragment, so paste can anchor it at a point. */
export function fragmentOrigin(fragment: GraphFragment): { x: number; y: number } {
  return {
    x: Math.min(...fragment.nodes.map((n) => n.position.x)),
    y: Math.min(...fragment.nodes.map((n) => n.position.y)),
  };
}
