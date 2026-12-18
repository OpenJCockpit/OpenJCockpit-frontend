import { useContext, useEffect, type ReactNode } from 'react';
import { act, createEvent, fireEvent, screen, waitFor } from '@testing-library/react';

import { NodeActionsContext, type NodeActions } from '../registry';
import Editor from './Editor';
import { useUiStore } from './uiStore';
import { loadFixture } from './inspector/inspectorTestUtils';
import { renderWithStore, workflowStore } from './editorTestUtils';
import { FIT_VIEW_OPTIONS } from './canvas/fitView';

// React Flow is replaced by a stub that publishes its props, so the editor's own handlers can be
// driven directly. jsdom cannot produce the pointer gestures that make React Flow call them.
type Props = Record<string, (...args: never[]) => unknown>;
interface Hoisted {
  props: Record<string, unknown>;
  probe: (() => unknown) | undefined;
  connection: Record<string, unknown>;
  fitView: ReturnType<typeof vi.fn>;
}
const h = vi.hoisted((): Hoisted => ({
  props: {},
  probe: undefined,
  connection: { inProgress: false },
  fitView: vi.fn(),
}));

vi.mock('@xyflow/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@xyflow/react')>();
  return {
    ...actual,
    ReactFlow: (props: Record<string, unknown>) => {
      h.props = props;
      return <div data-testid="flow">{h.probe?.() as ReactNode}</div>;
    },
    useConnection: () => h.connection,
    useReactFlow: () => ({
      ...actual.useReactFlow(),
      fitView: h.fitView,
      screenToFlowPosition: (p: { x: number; y: number }) => p,
    }),
  };
});

const flow = () => h.props as unknown as Props;
const call = (name: string, ...args: unknown[]) => {
  let result: unknown;
  act(() => {
    result = (flow()[name] as (...a: unknown[]) => unknown)(...args);
  });
  return result;
};

let actions: NodeActions | undefined;
function Probe() {
  const current = useContext(NodeActionsContext);
  // Published from an effect: tests read the latest actions without writing outside render.
  useEffect(() => {
    actions = current;
  });
  return null;
}

beforeEach(() => {
  h.connection = { inProgress: false };
  h.fitView.mockClear();
  h.probe = () => <Probe />;
  actions = undefined;
  loadFixture();
});

const mount = () => renderWithStore(<Editor />);
const ref = (id: string | null) => (id === null ? undefined : { id });
const handlePair = (from: string, to: string) => ({
  fromNode: ref(from),
  toNode: ref(to),
  fromHandle: { id: 'out' },
  toHandle: { id: 'in' },
});

describe('node actions', () => {
  it('writes annotation patches to the workflow', () => {
    mount();
    const id = workflowStore.getState().addNote({ x: 0, y: 0 });
    act(() => actions!.updateAnnotation(id, { text: 'hi' }));
    expect(workflowStore.getState().getDefinition().annotations[0]).toMatchObject({ text: 'hi' });
  });

  it('opens the problems dock and scrolls to the node entry', async () => {
    mount();
    const entry = document.createElement('li');
    entry.className = 'problems';
    const row = document.createElement('div');
    row.dataset.nodeId = 'llm1';
    const scrollIntoView = vi.fn();
    Object.assign(row, { scrollIntoView });
    entry.append(row);
    document.body.append(entry);
    act(() => actions!.showInProblems('llm1'));
    expect(useUiStore.getState().problemsOpen).toBe(true);
    await act(() => new Promise((r) => requestAnimationFrame(r)));
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
    entry.remove();
  });

  it('tolerates a missing entry or a browser without scrollIntoView', async () => {
    mount();
    const entry = document.createElement('li');
    entry.className = 'problems';
    const row = document.createElement('div');
    row.dataset.nodeId = 'llm1';
    entry.append(row);
    document.body.append(entry);
    act(() => actions!.showInProblems('llm1'));
    act(() => actions!.showInProblems('gone'));
    await act(() => new Promise((r) => requestAnimationFrame(r)));
    expect(useUiStore.getState().problemsOpen).toBe(true);
    entry.remove();
  });
});

describe('layout on open', () => {
  const positions = () =>
    new Set(
      workflowStore
        .getState()
        .nodes.filter((n) => n.type !== 'note' && n.type !== 'group')
        .map((n) => `${n.position.x},${n.position.y}`),
    );

  it('arranges a graph whose nodes all sit at one point (no stored layout)', async () => {
    act(() =>
      workflowStore.setState({
        nodes: workflowStore.getState().nodes.map((n) => ({ ...n, position: { x: 0, y: 0 } })),
      }),
    );
    expect(positions().size).toBe(1);
    mount();
    await waitFor(() => expect(positions().size).toBeGreaterThan(1));
  });

  it('leaves a graph that already has a layout alone', async () => {
    const before = positions();
    mount();
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(positions()).toEqual(before);
  });
});

describe('viewport on workflow change', () => {
  it('fits the view when another workflow without a saved viewport opens', () => {
    mount();
    act(() => workflowStore.setState({ id: 'wf_other', viewport: undefined }));
    expect(h.fitView).toHaveBeenCalledWith(FIT_VIEW_OPTIONS);
  });

  it('keeps a saved viewport, and does nothing while the id is unchanged', () => {
    mount();
    act(() => workflowStore.setState({ name: 'Renamed' }));
    expect(h.fitView).not.toHaveBeenCalled();
    act(() => workflowStore.setState({ id: 'wf_other', viewport: { x: 1, y: 2, zoom: 1 } }));
    expect(h.fitView).not.toHaveBeenCalled();
  });

  it('clears the notice when the workflow changes', () => {
    mount();
    act(() => useUiStore.getState().showNotice('Hello'));
    expect(screen.getByText('Hello')).toBeInTheDocument();
    act(() => workflowStore.setState({ id: 'wf_other' }));
    expect(screen.queryByText('Hello')).toBeNull();
  });
});

describe('deleting', () => {
  const groupSetup = () => {
    const groupId = workflowStore.getState().groupNodes(['jev1', 'llm1'])!;
    const all = workflowStore.getState().nodes;
    return { groupId, all, byId: (id: string) => all.find((n) => n.id === id)! };
  };

  it('passes everything through when no group is involved', async () => {
    mount();
    const nodes = [workflowStore.getState().nodes[0]!];
    const edges = workflowStore.getState().edges.slice(0, 1);
    expect(await call('onBeforeDelete', { nodes, edges })).toEqual({ nodes, edges });
  });

  it('deletes only the group, keeping children that are not selected', async () => {
    mount();
    const { groupId, byId } = groupSetup();
    act(() => workflowStore.getState().selectNodes([groupId]));
    const edges = workflowStore.getState().edges;
    const doomed = [byId(groupId), byId('jev1'), byId('llm1')];
    const result = (await call('onBeforeDelete', { nodes: doomed, edges })) as {
      nodes: { id: string }[];
      edges: { id: string; selected?: boolean; source: string; target: string }[];
    };
    expect(result.nodes.map((n) => n.id)).toEqual([groupId]);
    for (const e of result.edges) expect([e.source, e.target]).toContain(groupId);
  });

  it('also deletes children that are selected, and keeps selected edges', async () => {
    mount();
    const { groupId, byId } = groupSetup();
    act(() => workflowStore.getState().selectNodes([groupId, 'jev1']));
    const edges = workflowStore.getState().edges.map((e) => ({ ...e, selected: true }));
    const doomed = [byId(groupId), byId('jev1'), byId('llm1')];
    const result = (await call('onBeforeDelete', { nodes: doomed, edges })) as {
      nodes: { id: string }[];
      edges: unknown[];
    };
    expect(result.nodes.map((n) => n.id)).toEqual([groupId, 'jev1']);
    expect(result.edges).toHaveLength(edges.length);
  });

  it('drops unselected edges that touch no deleted node', async () => {
    mount();
    const { groupId, byId } = groupSetup();
    const edges = workflowStore.getState().edges.map((e) => ({ ...e, selected: false }));
    const result = (await call('onBeforeDelete', {
      nodes: [byId(groupId), byId('jev1')],
      edges,
    })) as { edges: { source: string; target: string }[] };
    for (const e of result.edges) expect([e.source, e.target]).toContain(groupId);
    expect(result.edges.length).toBeLessThan(edges.length);
  });
});

describe('connections', () => {
  it('validates a connection against the registry', () => {
    mount();
    const ok = { source: 'input1', sourceHandle: 'out', target: 'llm1', targetHandle: 'in' };
    expect(call('isValidConnection', ok)).toBe(true);
    expect(call('isValidConnection', { ...ok, target: 'input1' })).toBe(false);
  });

  it('explains a refused connection when released on a handle', () => {
    mount();
    const state = {
      ...handlePair('input1', 'input1'),
      isValid: false,
    };
    call('onConnectEnd', new MouseEvent('mouseup'), state);
    expect(useUiStore.getState().notice?.text).toMatch(/connect to itself/);
  });

  it('falls back to null handle ids', () => {
    mount();
    call('onConnectEnd', new MouseEvent('mouseup'), {
      fromNode: ref('input1'),
      toNode: ref('input1'),
      fromHandle: {},
      toHandle: {},
      isValid: false,
    });
    expect(useUiStore.getState().notice?.text).toMatch(/connect to itself/);
  });

  it('stays quiet when the release is a cancel, valid, or incomplete', () => {
    mount();
    const full = { ...handlePair('input1', 'input1'), isValid: false };
    const cases: Record<string, unknown>[] = [
      { ...full, toHandle: null },
      { ...full, fromHandle: null },
      { ...full, toNode: null },
      { ...full, fromNode: null },
      { ...full, isValid: true },
      { ...full, isValid: null },
      // Refused by the connection check no longer: the verdict is ok, so nothing to explain.
      { ...handlePair('input1', 'llm1'), isValid: false },
    ];
    for (const state of cases) call('onConnectEnd', new MouseEvent('mouseup'), state);
    expect(useUiStore.getState().notice).toBeUndefined();
  });
});

describe('connection tooltip', () => {
  const canvas = () => document.querySelector('[data-connection]') as HTMLElement;

  it('is absent while idle', () => {
    mount();
    expect(canvas()).toHaveAttribute('data-connection', 'none');
    expect(screen.queryByText(/connect to itself/)).toBeNull();
  });

  it('marks a valid connection in progress, with no tooltip', () => {
    h.connection = {
      inProgress: true,
      isValid: null,
      ...handlePair('input1', 'llm1'),
      pointer: { x: 1, y: 2 },
    };
    mount();
    expect(canvas()).toHaveAttribute('data-connection', 'valid');
    expect(screen.queryByText(/connect to itself/)).toBeNull();
  });

  it('explains why the connection under the pointer is refused', () => {
    h.connection = {
      inProgress: true,
      isValid: false,
      ...handlePair('input1', 'input1'),
      pointer: { x: 10, y: 20 },
    };
    mount();
    expect(canvas()).toHaveAttribute('data-connection', 'invalid');
    expect(screen.getByText(/connect to itself/)).toBeInTheDocument();
  });

  it('uses null handle ids when the handles have none', () => {
    h.connection = {
      inProgress: true,
      isValid: false,
      fromNode: ref('input1'),
      toNode: ref('input1'),
      fromHandle: {},
      toHandle: {},
      pointer: { x: 0, y: 0 },
    };
    mount();
    expect(screen.getByText(/connect to itself/)).toBeInTheDocument();
  });

  it.each(['toHandle', 'toNode', 'fromNode'])('shows no tooltip without a %s', (missing) => {
    h.connection = {
      inProgress: true,
      isValid: false,
      ...handlePair('input1', 'input1'),
      [missing]: null,
      pointer: { x: 0, y: 0 },
    };
    mount();
    expect(screen.queryByText(/connect to itself/)).toBeNull();
  });
});

describe('context menus', () => {
  const mouse = (x = 5, y = 6) => {
    const e = createEvent.contextMenu(document.body, { clientX: x, clientY: y });
    return e;
  };

  it('selects a node that was not selected and opens its menu', () => {
    mount();
    const e = mouse();
    call('onNodeContextMenu', e, { id: 'llm1' });
    expect(e.defaultPrevented).toBe(true);
    expect(workflowStore.getState().nodes.find((n) => n.id === 'llm1')!.selected).toBe(true);
    expect(useUiStore.getState().contextMenu?.target).toEqual({ kind: 'node', id: 'llm1' });
  });

  it('keeps a selection the node is already part of', () => {
    mount();
    act(() => workflowStore.getState().selectNodes(['llm1', 'jev1']));
    call('onNodeContextMenu', mouse(), { id: 'llm1' });
    expect(workflowStore.getState().nodes.filter((n) => n.selected)).toHaveLength(2);
  });

  it('opens the menu for a selection without changing it', () => {
    mount();
    act(() => workflowStore.getState().selectNodes(['llm1', 'jev1']));
    call('onSelectionContextMenu', mouse());
    expect(useUiStore.getState().contextMenu?.target).toEqual({ kind: 'node', id: undefined });
    expect(workflowStore.getState().nodes.filter((n) => n.selected)).toHaveLength(2);
  });

  it('selects an edge and opens its menu', () => {
    mount();
    call('onEdgeContextMenu', mouse(), { id: 'e1' });
    expect(workflowStore.getState().edges.find((e) => e.id === 'e1')!.selected).toBe(true);
    expect(useUiStore.getState().contextMenu?.target).toEqual({ kind: 'edge', id: 'e1' });
  });

  it('opens the pane menu and closes it when the canvas moves', () => {
    mount();
    call('onPaneContextMenu', mouse(7, 8));
    expect(useUiStore.getState().contextMenu).toMatchObject({ x: 7, y: 8 });
    call('onMoveStart');
    expect(useUiStore.getState().contextMenu).toBeUndefined();
  });
});

describe('dragging onto the canvas', () => {
  const dragEvent = (type: 'dragOver' | 'drop', dataTransfer?: unknown) => {
    const e = createEvent[type](screen.getByTestId('flow'));
    Object.defineProperty(e, 'dataTransfer', { value: dataTransfer });
    return e;
  };

  it('ignores drags without a data transfer or without types', () => {
    mount();
    const none = dragEvent('dragOver');
    call('onDragOver', none);
    const bare = dragEvent('dragOver', {});
    call('onDragOver', bare);
    expect(none.defaultPrevented).toBe(false);
    expect(bare.defaultPrevented).toBe(false);
  });

  it('ignores a drop without a data transfer', () => {
    mount();
    const before = workflowStore.getState().nodes;
    call('onDrop', dragEvent('drop'));
    expect(workflowStore.getState().nodes).toBe(before);
  });

  it('does not import a dropped file that is not JSON by name or type', () => {
    mount();
    const file = new File(['x'], 'pic.png', { type: 'image/png' });
    const drop = dragEvent('drop', { files: [file], types: ['Files'], getData: () => '' });
    call('onDrop', drop);
    expect(drop.defaultPrevented).toBe(false);
  });

  it('imports a file recognised by its JSON type alone', () => {
    mount();
    const file = new File(['{nope'], 'noext', { type: 'application/json' });
    const drop = dragEvent('drop', { files: [file], types: ['Files'], getData: () => '' });
    call('onDrop', drop);
    expect(drop.defaultPrevented).toBe(true);
  });

  it('only reacts to file drags entering and leaving', () => {
    mount();
    const zone = document.querySelector('[data-connection]') as HTMLElement;
    fireEvent.dragEnter(zone, { dataTransfer: { types: ['text/plain'] } });
    expect(zone).not.toHaveAttribute('data-file-drag');
    fireEvent.dragEnter(zone, { dataTransfer: { types: ['Files'] } });
    expect(zone).toHaveAttribute('data-file-drag', 'true');
    fireEvent.dragLeave(zone, { dataTransfer: { types: ['text/plain'] } });
    expect(zone).toHaveAttribute('data-file-drag', 'true');
    fireEvent.dragEnter(zone, { dataTransfer: undefined });
    fireEvent.dragLeave(zone, { dataTransfer: { types: ['Files'] } });
    expect(zone).not.toHaveAttribute('data-file-drag');
  });
});
