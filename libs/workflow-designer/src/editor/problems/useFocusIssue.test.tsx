import { act } from '@testing-library/react';
import { useEffect } from 'react';

import type { ValidationIssue } from '@openjcockpit/workflow-designer-core';
import { loadFixture } from '../inspector/inspectorTestUtils';
import { useFocusIssue } from './useFocusIssue';
import { renderWithStore, workflowStore } from '../editorTestUtils';

const fitView = vi.fn();
vi.mock('@xyflow/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@xyflow/react')>();
  return { ...actual, useReactFlow: () => ({ ...actual.useReactFlow(), fitView }) };
});

let focusIssue: ReturnType<typeof useFocusIssue>;
function Harness() {
  const current = useFocusIssue();
  useEffect(() => {
    focusIssue = current;
  });
  return null;
}

const issue = (over: Partial<ValidationIssue>): ValidationIssue => ({
  level: 'error',
  code: 'x',
  message: 'm',
  ...over,
});
const selectedEdges = () =>
  workflowStore
    .getState()
    .edges.filter((e) => e.selected)
    .map((e) => e.id);

beforeEach(() => {
  fitView.mockClear();
  loadFixture();
  vi.stubGlobal('matchMedia', undefined);
  renderWithStore(<Harness />);
});
afterEach(() => vi.unstubAllGlobals());

describe('useFocusIssue', () => {
  it('does nothing for an issue that belongs to the workflow as a whole', () => {
    act(() => focusIssue(issue({})));
    expect(fitView).not.toHaveBeenCalled();
  });

  it('does nothing for an issue whose node is gone', () => {
    act(() => focusIssue(issue({ nodeId: 'ghost' })));
    expect(fitView).not.toHaveBeenCalled();
    expect(workflowStore.getState().nodes.some((n) => n.selected)).toBe(false);
  });

  it('selects an edge and fits its end nodes, animating by default', () => {
    const e = workflowStore.getState().edges[0]!;
    act(() => focusIssue(issue({ edgeId: e.id })));
    expect(selectedEdges()).toEqual([e.id]);
    expect(fitView).toHaveBeenCalledWith(
      expect.objectContaining({ nodes: [{ id: e.source }, { id: e.target }], duration: 300 }),
    );
  });

  it('fits the edge without animation under reduced motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const e = workflowStore.getState().edges[0]!;
    act(() => focusIssue(issue({ edgeId: e.id })));
    expect(fitView).toHaveBeenCalledWith(expect.objectContaining({ duration: 0 }));
  });
});
