// @vitest-environment node
import { fromDefinition, WorkflowSchema } from '../schema';
import { DEFAULT_NODE_SIZE } from './buildElkGraph';
import { computeLayout, type LayoutInput } from './computeLayout';

const n = (id: string, inPorts = ['in'], outPorts = ['out']) => ({
  id,
  ...DEFAULT_NODE_SIZE,
  inPorts,
  outPorts,
});
const e = (source: string, target: string, sourceHandle?: string) => ({
  id: `${source}-${target}-${sourceHandle ?? ''}`,
  source,
  target,
  sourceHandle,
});

function overlaps(input: LayoutInput, pos: Record<string, { x: number; y: number }>) {
  const r = input.nodes.map((node) => ({ ...pos[node.id], w: node.width, h: node.height }));
  return r.some((a, i) =>
    r
      .slice(i + 1)
      .some(
        (b) => a.x! < b.x! + b.w && b.x! < a.x! + a.w && a.y! < b.y! + b.h && b.y! < a.y! + a.h,
      ),
  );
}

describe('computeLayout', () => {
  it('returns {} for an empty graph', async () => {
    expect(await computeLayout({ nodes: [], edges: [] })).toEqual({});
  });

  it('puts a single node at the origin', async () => {
    expect(await computeLayout({ nodes: [n('a')], edges: [] })).toEqual({ a: { x: 0, y: 0 } });
  });

  it('lays a chain left to right', async () => {
    const p = await computeLayout({
      nodes: [n('a'), n('b'), n('c')],
      edges: [e('a', 'b'), e('b', 'c')],
    });
    expect(p.a!.x).toBeLessThan(p.b!.x);
    expect(p.b!.x).toBeLessThan(p.c!.x);
    expect(Math.abs(p.a!.y - p.c!.y)).toBeLessThan(1);
  });

  it('fan-out and fan-in do not overlap and the join is rightmost', async () => {
    const input = {
      nodes: [n('a'), n('b1'), n('b2'), n('b3'), n('j')],
      edges: [e('a', 'b1'), e('a', 'b2'), e('a', 'b3'), e('b1', 'j'), e('b2', 'j'), e('b3', 'j')],
    };
    const p = await computeLayout(input);
    expect(overlaps(input, p)).toBe(false);
    expect(p.j!.x).toBeGreaterThan(Math.max(p.b1!.x, p.b2!.x, p.b3!.x));
  });

  it('keeps branch port order top to bottom', async () => {
    const p = await computeLayout({
      nodes: [n('c', ['in'], ['true', 'false']), n('t'), n('f')],
      edges: [e('c', 'f', 'false'), e('c', 't', 'true')],
    });
    expect(p.t!.y).toBeLessThan(p.f!.y);
  });

  it('handles cycles', async () => {
    const p = await computeLayout({
      nodes: [n('a'), n('b'), n('c')],
      edges: [e('a', 'b'), e('b', 'c'), e('c', 'a')],
    });
    expect(Object.keys(p).sort()).toEqual(['a', 'b', 'c']);
    expect(p.a!.x).toBeLessThan(p.b!.x);
    expect(p.b!.x).toBeLessThan(p.c!.x);
  });

  it('handles self-loops and disconnected components', async () => {
    const input = { nodes: [n('a'), n('b'), n('x')], edges: [e('a', 'a'), e('a', 'b')] };
    const p = await computeLayout(input);
    expect(Object.keys(p)).toHaveLength(3);
    expect(overlaps(input, p)).toBe(false);
  });

  it('is deterministic', async () => {
    const input = {
      nodes: [n('a'), n('b'), n('c'), n('d')],
      edges: [e('a', 'b'), e('a', 'c'), e('b', 'd'), e('c', 'd')],
    };
    expect(await computeLayout(input)).toEqual(await computeLayout(input));
  });
});

const files = import.meta.glob<string>('../../examples/*.workflow.json', {
  query: '?raw',
  import: 'default',
  eager: true,
});

describe('bundled examples', () => {
  it.each(Object.entries(files))('%s lays out without overlaps', async (_f, text) => {
    const state = fromDefinition(WorkflowSchema.parse(JSON.parse(text)));
    const input: LayoutInput = {
      nodes: state.nodes.map((node) => n(node.id)),
      edges: state.edges.map((edge) => ({ id: edge.id, source: edge.source, target: edge.target })),
    };
    const p = await computeLayout(input);
    expect(Object.keys(p)).toHaveLength(input.nodes.length);
    expect(overlaps(input, p)).toBe(false);
  });
});
