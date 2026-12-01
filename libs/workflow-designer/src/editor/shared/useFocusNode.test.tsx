import { act } from '@testing-library/react';
import { useEffect } from 'react';

import { loadFixture } from '../inspector/inspectorTestUtils';
import { focusNodeElement, useFocusNode } from './useFocusNode';
import { renderWithStore, workflowStore } from '../editorTestUtils';

const fitView = vi.fn();
vi.mock('@xyflow/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@xyflow/react')>();
  return { ...actual, useReactFlow: () => ({ ...actual.useReactFlow(), fitView }) };
});

let focusNode: ReturnType<typeof useFocusNode>;
function Harness() {
  const current = useFocusNode();
  useEffect(() => {
    focusNode = current;
  });
  return null;
}

beforeEach(() => {
  fitView.mockClear();
  loadFixture();
  vi.stubGlobal('matchMedia', undefined);
  renderWithStore(<Harness />);
});
afterEach(() => vi.unstubAllGlobals());

describe('useFocusNode', () => {
  it('selects only the node and shows it, animating when the browser cannot say otherwise', () => {
    act(() => focusNode('llm1'));
    expect(
      workflowStore
        .getState()
        .nodes.filter((n) => n.selected)
        .map((n) => n.id),
    ).toEqual(['llm1']);
    expect(fitView).toHaveBeenCalledWith(
      expect.objectContaining({ nodes: [{ id: 'llm1' }], duration: 300 }),
    );
  });

  it('skips the animation under reduced motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    act(() => focusNode('llm1'));
    expect(fitView).toHaveBeenCalledWith(expect.objectContaining({ duration: 0 }));
  });

  it('does nothing for an id that is not in the workflow', () => {
    const before = workflowStore.getState().nodes;
    act(() => focusNode('ghost'));
    expect(workflowStore.getState().nodes).toBe(before);
    expect(fitView).not.toHaveBeenCalled();
  });
});

describe('focusNodeElement', () => {
  it('focuses the rendered node a frame later, and ignores a node that is not rendered', async () => {
    const el = document.body.appendChild(document.createElement('div'));
    el.className = 'react-flow__node';
    el.dataset.id = 'llm1';
    el.tabIndex = 0;
    focusNodeElement('llm1');
    focusNodeElement('ghost');
    await act(() => new Promise((resolve) => requestAnimationFrame(resolve)));
    expect(el).toHaveFocus();
    el.remove();
  });
});
