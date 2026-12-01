import { MAX_FRAGMENT_NODES, parseFragment, serializeFragment } from './clipboard';

const fragmentNode = (id: string) => ({
  id,
  type: 'llm',
  position: { x: 0, y: 0 },
  data: { config: {}, join: 'any' as const },
});
const text = (count: number) =>
  serializeFragment({
    nodes: Array.from({ length: count }, (_, i) => fragmentNode(`n${i}`)),
    edges: [],
  });

describe('parseFragment', () => {
  it('round-trips a fragment', () => {
    expect(parseFragment(text(2))?.nodes).toHaveLength(2);
  });

  it('rejects text that is not JSON, or not a fragment', () => {
    expect(parseFragment('{nope')).toBeUndefined();
    expect(parseFragment('{"kind":"other"}')).toBeUndefined();
  });

  it('rejects an empty fragment and one that is too large', () => {
    expect(parseFragment(text(0))).toBeUndefined();
    expect(parseFragment(text(MAX_FRAGMENT_NODES + 1))).toBeUndefined();
    expect(parseFragment(text(MAX_FRAGMENT_NODES))).toBeDefined();
  });
});
