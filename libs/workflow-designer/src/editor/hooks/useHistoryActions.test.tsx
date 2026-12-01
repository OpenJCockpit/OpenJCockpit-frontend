import { act } from '@testing-library/react';
import { useEffect } from 'react';

import { loadFixture } from '../inspector/inspectorTestUtils';
import { useHistoryActions } from './useHistoryActions';
import { useUiStore } from '../uiStore';
import { renderWithStore, workflowStore } from '../editorTestUtils';

const fitView = vi.fn();
const getViewport = vi.fn(() => ({ x: 0, y: 0, zoom: 0.8 }));
const getNodesBounds = vi.fn(() => ({ x: 0, y: 0, width: 100, height: 50 }));
vi.mock('@xyflow/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@xyflow/react')>();
  return { ...actual, useReactFlow: () => ({ fitView, getViewport, getNodesBounds }) };
});

let actions: ReturnType<typeof useHistoryActions>;
function Harness() {
  const current = useHistoryActions();
  // Published from an effect: tests read the latest actions without writing outside render.
  useEffect(() => {
    actions = current;
  });
  return null;
}

beforeEach(() => {
  fitView.mockClear();
  act(() => loadFixture());
  document.body.innerHTML = '<div class="react-flow"></div>';
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
    width: 1000,
    height: 800,
  } as DOMRect);
  renderWithStore(<Harness />);
});
afterEach(() => vi.restoreAllMocks());

const removeAndUndo = (ids: string[]) => {
  act(() => workflowStore.getState().removeNodes(ids));
  act(() => actions.undo());
};

describe('useHistoryActions', () => {
  it('fits an off-screen restored node without zooming in', () => {
    getNodesBounds.mockReturnValueOnce({ x: 5000, y: 0, width: 100, height: 50 });
    removeAndUndo(['llm1']);
    expect(fitView).toHaveBeenCalledWith({
      nodes: [{ id: 'llm1' }],
      padding: 0.3,
      duration: 200,
      maxZoom: 0.8,
    });
  });

  it('does nothing when the restored node is visible', () => {
    removeAndUndo(['llm1']);
    expect(fitView).not.toHaveBeenCalled();
  });

  it('does nothing for an undone add or an edge-only change', () => {
    getNodesBounds.mockReturnValue({ x: 5000, y: 0, width: 1, height: 1 });
    let id = '';
    act(() => void (id = workflowStore.getState().addNode('llm', { x: 0, y: 0 })!));
    act(() => actions.undo());
    act(() => workflowStore.getState().removeEdges(['e1']));
    act(() => actions.undo());
    expect(fitView).not.toHaveBeenCalled();
    expect(id).not.toBe('');
    getNodesBounds.mockReturnValue({ x: 0, y: 0, width: 100, height: 50 });
  });

  it('announces a change to several nodes by count', () => {
    act(() => workflowStore.getState().removeNodes(['llm1', 'jev1']));
    act(() => actions.undo());
    expect(useUiStore.getState().notice?.text).toBe('Undid change to 2 nodes');
    act(() => actions.redo());
    expect(useUiStore.getState().notice?.text).toBe('Redid change to 2 nodes');
  });

  it('announces undo and redo with a non-empty message', () => {
    act(() => workflowStore.getState().updateNodeMeta('llm1', { label: 'Escalate' }));
    act(() => actions.undo());
    expect(useUiStore.getState().notice?.text).toBe('Undid change to 1 node');
    act(() => actions.redo());
    expect(useUiStore.getState().notice?.text).toBe('Redid change to 1 node');
  });

  it('says nothing for an edge-only undo, since the history only tracks node ids', () => {
    act(() => useUiStore.getState().clearNotice());
    act(() => workflowStore.getState().removeEdges(['e1']));
    act(() => actions.undo());
    expect(useUiStore.getState().notice).toBeUndefined();
  });
});
