import { buildElkGraph, type LayoutInput } from './buildElkGraph';

export type { LayoutInput };

/** Top-left positions in flow coordinates, keyed by node id, with the bounding box at (0, 0). */
export async function computeLayout(
  input: LayoutInput,
): Promise<Record<string, { x: number; y: number }>> {
  if (input.nodes.length === 0) return {};
  const { default: ELK } = await import('elkjs/lib/elk.bundled.js');
  const laidOut = await new ELK().layout(buildElkGraph(input));

  const raw = (laidOut.children ?? []).map((c) => ({ id: c.id, x: c.x ?? 0, y: c.y ?? 0 }));
  const minX = Math.min(...raw.map((r) => r.x));
  const minY = Math.min(...raw.map((r) => r.y));
  const out: Record<string, { x: number; y: number }> = {};
  for (const r of raw) out[r.id] = { x: r.x - minX, y: r.y - minY };
  return out;
}
