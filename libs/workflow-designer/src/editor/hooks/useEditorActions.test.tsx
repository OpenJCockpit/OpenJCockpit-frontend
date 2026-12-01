import { act } from '@testing-library/react';
import { useEffect } from 'react';

import { loadFixture } from '../inspector/inspectorTestUtils';
import { useEditorActions } from './useEditorActions';
import { useUiStore } from '../uiStore';
import { memoryClipboard } from '../canvas/clipboard';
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

describe('useEditorActions edge cases', () => {
  const fragmentNode = (type: string) => ({
    id: 'x1',
    type,
    position: { x: 0, y: 0 },
    data: { config: {}, join: 'any' as const },
  });

  it('says nothing for a paste where no node could be created', () => {
    act(() => actions.pasteFragment({ nodes: [fragmentNode('mystery')], edges: [] }));
    expect(notice()).toBeUndefined();
  });

  it('ignores an empty fragment, and a paste with nothing on the clipboard', () => {
    const before = workflowStore.getState().nodes;
    act(() => actions.pasteFragment({ nodes: [], edges: [] }));
    memoryClipboard.set(undefined);
    act(() => actions.paste());
    expect(workflowStore.getState().nodes).toBe(before);
  });

  it('pastes at the origin when there is no canvas to measure', () => {
    document.body.innerHTML = '';
    act(() => workflowStore.getState().selectNodes(['llm1']));
    act(() => {
      actions.copy();
    });
    const before = workflowStore.getState().nodes.length;
    act(() => actions.paste());
    expect(workflowStore.getState().nodes).toHaveLength(before + 1);
    expect(screenToFlowPosition).not.toHaveBeenCalled();
  });

  it('adds a note at the origin when there is no canvas to measure', () => {
    document.body.innerHTML = '';
    screenToFlowPosition.mockClear();
    act(() => actions.addNote());
    const note = workflowStore.getState().nodes.find((n) => n.type === 'note')!;
    expect(note.position).toEqual({ x: 0, y: 0 });
    expect(screenToFlowPosition).not.toHaveBeenCalled();
  });

  it('stays quiet when auto-layout did not apply', async () => {
    runAutoLayout.mockResolvedValueOnce(false);
    act(() => actions.autoLayout());
    await act(async () => {});
    expect(notice()).toBeUndefined();
  });

  it('copies to the system clipboard when there is no clipboard event, and survives a refusal', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('denied'));
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    act(() => workflowStore.getState().selectNodes(['llm1']));
    let copied = false;
    act(() => {
      copied = actions.copy();
    });
    await act(async () => {});
    expect(copied).toBe(true);
    expect(writeText).toHaveBeenCalled();
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    act(() => {
      actions.copy();
    });
  });

  it('copies into a clipboard event when one is given, and reports nothing to copy', () => {
    const data = { setData: vi.fn() } as unknown as DataTransfer;
    act(() => workflowStore.getState().selectNodes(['llm1']));
    act(() => {
      expect(actions.copy(data)).toBe(true);
    });
    expect(data.setData).toHaveBeenCalledWith('text/plain', expect.any(String));
    act(() => workflowStore.getState().clearSelection());
    act(() => {
      expect(actions.cut()).toBe(false);
    });
  });

  it('does not announce a duplicate that created nothing', () => {
    act(() => workflowStore.getState().selectNodes(['llm1']));
    workflowStore.setState({ insertFragment: () => [] });
    act(() => actions.duplicate());
    expect(notice()).toBeUndefined();
  });

  it('names what was added from whatever the store reports', () => {
    const report = (id: string) => {
      workflowStore.setState({ insertFragment: () => [id] });
      act(() => workflowStore.getState().selectNodes(['llm1']));
      act(() => actions.duplicate());
      return notice();
    };
    act(() =>
      workflowStore.setState({
        nodes: [
          ...workflowStore.getState().nodes,
          {
            id: 'g1',
            type: 'group',
            position: { x: 0, y: 0 },
            data: { annotation: { id: 'g1', kind: 'group', title: '', color: 'blue' } },
          },
          {
            id: 'm1',
            type: 'mystery',
            position: { x: 0, y: 0 },
            data: { config: {}, join: 'any' },
          },
          { id: 'u1', position: { x: 0, y: 0 }, data: { config: {}, join: 'any' } },
        ],
      } as never),
    );
    expect(report('ghost')).toBe('Added node');
    expect(report('g1')).toBe('Added group');
    expect(report('m1')).toBe('Added mystery');
    expect(report('u1')).toBe('Added node');
  });

  it('groups and ungroups the selection', () => {
    act(() => workflowStore.getState().selectNodes(['jev1', 'llm1']));
    act(() => actions.groupSelection());
    const group = workflowStore.getState().nodes.find((n) => n.type === 'group')!;
    act(() => workflowStore.getState().selectNodes([group.id]));
    act(() => actions.ungroupSelection());
    expect(workflowStore.getState().nodes.some((n) => n.type === 'group')).toBe(false);
  });
});
