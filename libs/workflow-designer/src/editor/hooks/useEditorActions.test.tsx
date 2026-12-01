import { act } from '@testing-library/react';
import { useEffect } from 'react';

import { loadFixture } from '../inspector/inspectorTestUtils';
import { useEditorActions } from './useEditorActions';
import { useUiStore } from '../uiStore';
import { renderWithStore, workflowStore } from '../editorTestUtils';

const fitView = vi.fn();
const screenToFlowPosition = vi.fn((p: { x: number; y: number }) => p);
const runAutoLayout = vi.fn(async () => true);
vi.mock('@xyflow/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@xyflow/react')>();
  return { ...actual, useReactFlow: () => ({ fitView, screenToFlowPosition }) };
});
vi.mock('../shared/useAutoLayout', () => ({
  useAutoLayout: () => ({ runAutoLayout, isLaying: false }),
}));

let actions: ReturnType<typeof useEditorActions>;
function Harness() {
  const current = useEditorActions();
  // Published from an effect: tests read the latest actions without writing outside render.
  useEffect(() => {
    actions = current;
  });
  return null;
}

beforeEach(() => {
  runAutoLayout.mockClear();
  act(() => {
    loadFixture();
    useUiStore.getState().clearNotice();
  });
  document.body.innerHTML = '<div class="react-flow"></div>';
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
    width: 1000,
    height: 800,
    left: 0,
    top: 0,
  } as DOMRect);
  renderWithStore(<Harness />);
});
afterEach(() => vi.restoreAllMocks());

const notice = () => useUiStore.getState().notice?.text;

describe('useEditorActions notices', () => {
  it('announces a single duplicated node by its type', () => {
    act(() => workflowStore.getState().selectNodes(['llm1']));
    act(() => actions.duplicate());
    expect(notice()).toBe('Added LLM');
  });

  it('announces several duplicated nodes by count', () => {
    act(() => workflowStore.getState().selectNodes(['llm1', 'jev1']));
    act(() => actions.duplicate());
    expect(notice()).toBe('Added 2 nodes');
  });

  it('announces a paste the same way as a duplicate', () => {
    act(() => workflowStore.getState().selectNodes(['llm1']));
    act(() => {
      actions.copy();
    });
    act(() => useUiStore.getState().clearNotice());
    act(() => {
      actions.paste();
    });
    expect(notice()).toBe('Added LLM');
  });

  it('announces a note as "Added note"', () => {
    act(() => actions.addNote());
    expect(notice()).toBe('Added note');
  });

  it('announces a mixed delete of nodes and edges', () => {
    // selectNodes/selectEdges are each exclusive of the other; set both flags directly to get a mixed selection.
    act(() =>
      workflowStore.setState((s) => ({
        nodes: s.nodes.map((n) => (n.id === 'llm1' ? { ...n, selected: true } : n)),
        edges: s.edges.map((e) => (e.id === 'e3' ? { ...e, selected: true } : e)),
      })),
    );
    act(() => actions.deleteSelection());
    expect(notice()).toBe('Deleted 1 node, 1 edge');
  });

  it('announces a node-only delete with correct pluralisation', () => {
    act(() => workflowStore.getState().selectNodes(['llm1', 'jev1']));
    act(() => actions.deleteSelection());
    expect(notice()).toBe('Deleted 2 nodes');
  });

  it('says nothing when nothing was selected to delete', () => {
    act(() => workflowStore.getState().clearSelection());
    act(() => actions.deleteSelection());
    expect(notice()).toBeUndefined();
  });

  it('announces auto-layout only for the user-invoked call, not when the graph is empty', async () => {
    act(() =>
      workflowStore.getState().removeNodes(workflowStore.getState().nodes.map((n) => n.id)),
    );
    act(() => actions.autoLayout());
    expect(runAutoLayout).not.toHaveBeenCalled();
    expect(notice()).toBeUndefined();
  });

  it('announces auto-layout when it actually ran', async () => {
    act(() => actions.autoLayout());
    await act(async () => {});
    expect(runAutoLayout).toHaveBeenCalled();
    expect(notice()).toBe('Auto-layout applied');
  });
});
