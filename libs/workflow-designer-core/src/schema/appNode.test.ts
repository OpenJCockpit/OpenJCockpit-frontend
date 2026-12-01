// @vitest-environment node
import { absolutePosition, nodeLabelOf, type AppNode } from './appNode';

const work = (
  id: string,
  extra: Partial<Pick<AppNode, 'width' | 'height' | 'measured' | 'parentId'>> = {},
): AppNode => ({
  id,
  type: 'agent',
  position: { x: 1, y: 2 },
  data: { config: {}, join: 'any', label: 'Review' },
  ...extra,
});
const group = (id: string): AppNode => ({
  id,
  type: 'group',
  position: { x: 100, y: 200 },
  data: { annotation: { id, kind: 'group', title: 'Triage', color: 'blue' } },
});
const note: AppNode = {
  id: 'n',
  type: 'note',
  position: { x: 0, y: 0 },
  data: { annotation: { id: 'n', kind: 'note', text: 't', color: 'yellow' } },
};

describe('nodeLabelOf', () => {
  it('returns a workflow node label, a group title, and nothing for a note', () => {
    expect(nodeLabelOf(work('a'))).toBe('Review');
    expect(nodeLabelOf(group('g'))).toBe('Triage');
    expect(nodeLabelOf(note)).toBeUndefined();
  });
});

describe('absolutePosition', () => {
  it('is the node position without a parent', () => {
    expect(absolutePosition(work('a'), [])).toEqual({ x: 1, y: 2 });
  });

  it('adds the parent position, and falls back to the own position when the parent is missing', () => {
    const child = work('a', { parentId: 'g' });
    expect(absolutePosition(child, [group('g'), child])).toEqual({ x: 101, y: 202 });
    expect(absolutePosition(child, [child])).toEqual({ x: 1, y: 2 });
  });
});
