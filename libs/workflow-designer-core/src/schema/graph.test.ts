// @vitest-environment node
import { buildAdjacency, canReach, forwardAdjacency, isInCycle, reachableFrom } from './graph';

const edges = (pairs: [string, string][]) =>
  buildAdjacency(
    pairs.map(([s, t], i) => ({ id: `e${i}`, source: { node: s }, target: { node: t } })),
  );

describe('graph helpers', () => {
  it('buildAdjacency maps node to successors', () => {
    expect(
      edges([
        ['a', 'b'],
        ['a', 'c'],
      ]).get('a'),
    ).toEqual(['b', 'c']);
  });

  it('reaches along a chain and excludes the start', () => {
    const adj = edges([
      ['a', 'b'],
      ['b', 'c'],
    ]);
    expect(reachableFrom(adj, 'a')).toEqual(new Set(['b', 'c']));
    expect(reachableFrom(adj, 'c')).toEqual(new Set());
  });

  it('handles branches and diamonds', () => {
    const adj = edges([
      ['a', 'b'],
      ['a', 'c'],
      ['b', 'd'],
      ['c', 'd'],
    ]);
    expect(reachableFrom(adj, 'a')).toEqual(new Set(['b', 'c', 'd']));
    expect(canReach(adj, 'b', 'd')).toBe(true);
    expect(canReach(adj, 'b', 'c')).toBe(false);
  });

  it('includes the start when it is on a cycle', () => {
    expect(reachableFrom(edges([['a', 'a']]), 'a')).toEqual(new Set(['a']));
    expect(
      reachableFrom(
        edges([
          ['a', 'b'],
          ['b', 'a'],
        ]),
        'a',
      ),
    ).toEqual(new Set(['a', 'b']));
    expect(
      reachableFrom(
        edges([
          ['a', 'b'],
          ['b', 'c'],
          ['c', 'a'],
        ]),
        'b',
      ),
    ).toEqual(new Set(['a', 'b', 'c']));
  });

  it('isInCycle distinguishes cycle members from bystanders', () => {
    const adj = edges([
      ['a', 'b'],
      ['b', 'c'],
      ['c', 'b'],
      ['c', 'd'],
    ]);
    expect(isInCycle(adj, 'b')).toBe(true);
    expect(isInCycle(adj, 'c')).toBe(true);
    expect(isInCycle(adj, 'a')).toBe(false);
    expect(isInCycle(adj, 'd')).toBe(false);
  });

  it('does not overflow the stack on a 5,000-node chain', () => {
    const pairs: [string, string][] = [];
    for (let i = 0; i < 5000; i++) pairs.push([`n${i}`, `n${i + 1}`]);
    const adj = edges(pairs);
    expect(reachableFrom(adj, 'n0').size).toBe(5000);
    expect(canReach(adj, 'n0', 'n5000')).toBe(true);
  });
});

describe('forwardAdjacency', () => {
  it('drops the edge that closes a loop, entered from the root', () => {
    const adj = edges([
      ['in', 'a'],
      ['a', 'b'],
      ['b', 'c'],
      ['c', 'a'],
    ]);
    const fwd = forwardAdjacency(adj, ['in'], ['in', 'a', 'b', 'c']);
    expect(canReach(fwd, 'a', 'c')).toBe(true);
    expect(canReach(fwd, 'c', 'a')).toBe(false);
  });

  it('keeps cross edges in a diamond', () => {
    const adj = edges([
      ['in', 'a'],
      ['in', 'b'],
      ['a', 'c'],
      ['b', 'c'],
    ]);
    const fwd = forwardAdjacency(adj, ['in'], ['in', 'a', 'b', 'c']);
    expect(canReach(fwd, 'b', 'c')).toBe(true);
  });

  it('handles nodes unreachable from the roots', () => {
    const adj = edges([
      ['x', 'y'],
      ['y', 'x'],
    ]);
    const fwd = forwardAdjacency(adj, [], ['x', 'y']);
    expect(canReach(fwd, 'x', 'y')).toBe(true);
    expect(canReach(fwd, 'y', 'x')).toBe(false);
  });
});
