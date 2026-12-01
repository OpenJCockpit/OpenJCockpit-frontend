// @vitest-environment node
import type { AppNode } from '@openjcockpit/workflow-designer-core';
import { fitGroup, groupAt, groupsFirst, refitGroups, releaseOrphans } from './groups';

const group = (id: string, x: number, y: number, w: number, h: number, parentId?: string) =>
  ({
    id,
    type: 'group',
    position: { x, y },
    width: w,
    height: h,
    ...(parentId && { parentId }),
    data: { annotation: { id, kind: 'group', title: id, color: 'blue' } },
  }) as unknown as AppNode;

const node = (id: string, x: number, y: number, parentId?: string) =>
  ({
    id,
    type: 'llm',
    position: { x, y },
    ...(parentId && { parentId }),
    data: { label: id, config: {} },
  }) as unknown as AppNode;

describe('groupAt', () => {
  it('prefers the smaller group when groups overlap, whatever the order', () => {
    const big = group('big', 0, 0, 400, 400);
    const small = group('small', 10, 10, 100, 100);
    expect(groupAt({ x: 50, y: 50 }, [big, small])).toBe('small');
    expect(groupAt({ x: 50, y: 50 }, [small, big])).toBe('small');
  });

  it('ignores groups that do not contain the point and non-group nodes', () => {
    expect(groupAt({ x: 900, y: 900 }, [group('g', 0, 0, 10, 10), node('n', 880, 880)])).toBe(
      undefined,
    );
  });
});

describe('groupsFirst', () => {
  it('moves groups to the front, keeping relative order', () => {
    const nodes = [
      node('a', 0, 0),
      group('g1', 0, 0, 10, 10),
      node('b', 0, 0),
      group('g2', 0, 0, 5, 5),
    ];
    expect(groupsFirst(nodes).map((n) => n.id)).toEqual(['g1', 'g2', 'a', 'b']);
  });

  it('returns the same array when groups already lead, or there are none', () => {
    const led = [group('g', 0, 0, 10, 10), node('a', 0, 0)];
    expect(groupsFirst(led)).toBe(led);
    const none = [node('a', 0, 0)];
    expect(groupsFirst(none)).toBe(none);
  });
});

describe('releaseOrphans', () => {
  it('keeps the screen position of a child whose group was removed', () => {
    const g = group('g', 100, 50, 300, 300);
    const child = node('c', 10, 20, 'g');
    const result = releaseOrphans([g, child], [child]);
    expect(result[0]).toMatchObject({ id: 'c', position: { x: 110, y: 70 } });
    expect(result[0]!.parentId).toBeUndefined();
  });

  it('keeps the position when the old group is not in the previous list either', () => {
    const child = node('c', 10, 20, 'gone');
    const result = releaseOrphans([], [child]);
    expect(result[0]).toMatchObject({ id: 'c', position: { x: 10, y: 20 } });
    expect(result[0]!.parentId).toBeUndefined();
  });

  it('leaves free nodes and members of surviving groups alone', () => {
    const next = [group('g', 0, 0, 10, 10), node('a', 1, 1, 'g'), node('b', 2, 2)];
    expect(releaseOrphans(next, next)).toBe(next);
    const mixed = [group('g', 0, 0, 10, 10), node('a', 1, 1, 'g'), node('o', 5, 5, 'gone')];
    const result = releaseOrphans(mixed, mixed);
    expect(result[1]).toBe(mixed[1]);
    expect(result[2]!.parentId).toBeUndefined();
  });
});

describe('fitGroup', () => {
  it('returns the nodes untouched for an unknown group', () => {
    const nodes = [node('a', 0, 0)];
    expect(fitGroup(nodes, 'nope', { x: 0, y: 0, w: 1, h: 1 })).toBe(nodes);
  });

  it('resizes the group and keeps members in place on screen', () => {
    const nodes = [group('g', 100, 100, 200, 200), node('m', 10, 10, 'g'), node('free', 5, 5)];
    const result = fitGroup(nodes, 'g', { x: 80, y: 90, w: 300, h: 250 });
    expect(result[0]).toMatchObject({ position: { x: 80, y: 90 }, width: 300, height: 250 });
    expect(result[1]!.position).toEqual({ x: 30, y: 20 });
    expect(result[2]).toBe(nodes[2]);
  });
});

describe('refitGroups', () => {
  it('fits groups around their members and leaves empty groups alone', () => {
    const empty = group('empty', 500, 500, 50, 50);
    const full = group('full', 0, 0, 10, 10);
    const result = refitGroups([empty, full, node('m', 100, 100, 'full')]);
    expect(result[0]).toBe(empty);
    expect(result[1]).toMatchObject({ width: 180 + 48, height: 60 + 48 });
  });
});
