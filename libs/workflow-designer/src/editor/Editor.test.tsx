import { act, createEvent, fireEvent, screen, waitFor, within } from '@testing-library/react';

import { DesignerLayout as App } from '../WorkflowDesigner';
import { ariaLabelForEdge, ariaLabelForNode } from './canvas/accessibleLabels';
import { reloadPrefs, useUiStore } from './uiStore';
import { NODE_TYPE_MIME } from './canvas/dnd';
import { loadFixture, node } from './inspector/inspectorTestUtils';
import {
  fixtureDefinition,
  renderWithStore,
  serializeWorkflow,
  workflowStore,
} from './editorTestUtils';

// jsdom reports a zero-size canvas, so the real screenToFlowPosition returns NaN. Wrap it to a known mapping.
const screenToFlowPosition = vi.fn((p: { x: number; y: number }) => ({ x: p.x + 1, y: p.y + 2 }));
vi.mock('@xyflow/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@xyflow/react')>();
  return { ...actual, useReactFlow: () => ({ ...actual.useReactFlow(), screenToFlowPosition }) };
});

type LayoutInput = import('@openjcockpit/workflow-designer-core/layout').LayoutInput;
const computeLayout =
  vi.fn<(input: LayoutInput) => Promise<Record<string, { x: number; y: number }>>>();
vi.mock('@openjcockpit/workflow-designer-core/layout', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@openjcockpit/workflow-designer-core/layout')>();
  return { ...actual, computeLayout: (input: LayoutInput) => computeLayout(input) };
});

beforeEach(() => {
  computeLayout.mockReset().mockResolvedValue({});
  localStorage.clear();
  act(() => {
    useUiStore.setState({
      snapToGrid: true,
      minimapVisible: true,
      minimapPosition: 'bottom-right',
    });
    workflowStore.getState().reset();
  });
});

async function renderApp() {
  const view = renderWithStore(
    <div style={{ width: 800, height: 600 }}>
      <App />
    </div>,
  );
  await act(async () => {}); // let the minimap's layout effects settle
  return view.container.querySelector('.react-flow') as HTMLElement;
}

const payload = (types: string[], value = '') => ({
  dataTransfer: { types, getData: () => value },
});

describe('Editor drag and drop', () => {
  it('renders the palette beside the canvas', async () => {
    await renderApp();
    expect(screen.getByRole('complementary', { name: 'Node palette' })).toBeInTheDocument();
  });

  it('renders the problems dock under the canvas', async () => {
    const canvas = await renderApp();
    const dock = screen.getByRole('region', { name: 'Problems' });
    expect(canvas.compareDocumentPosition(dock) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('accepts drags carrying a node type or files, and ignores other drags', async () => {
    const canvas = await renderApp();
    const ours = createEvent.dragOver(canvas, payload([NODE_TYPE_MIME]));
    fireEvent(canvas, ours);
    expect(ours.defaultPrevented).toBe(true);
    const files = createEvent.dragOver(canvas, payload(['Files']));
    fireEvent(canvas, files);
    expect(files.defaultPrevented).toBe(true);
    const text = createEvent.dragOver(canvas, payload(['text/plain']));
    fireEvent(canvas, text);
    expect(text.defaultPrevented).toBe(false);
  });

  it('adds a node at the drop position, snapped to the grid', async () => {
    const canvas = await renderApp();
    const before = workflowStore.getState().nodes.length;
    // jsdom has no DragEvent, so the init's clientX/clientY are dropped; set them on the event.
    const drop = createEvent.drop(
      canvas,
      payload([NODE_TYPE_MIME], JSON.stringify({ type: 'llm', variant: 'prompt' })),
    );
    Object.assign(drop, { clientX: 120, clientY: 80 });
    fireEvent(canvas, drop);
    const { nodes } = workflowStore.getState();
    expect(nodes).toHaveLength(before + 1);
    expect(nodes[nodes.length - 1]!.type).toBe('llm');
    expect(screenToFlowPosition).toHaveBeenCalledWith({ x: 120, y: 80 });
    // (121, 82) snaps to the 16px grid.
    expect(nodes[nodes.length - 1]!.position).toEqual({ x: 128, y: 80 });
  });

  it('does not snap the drop position when snapping is off', async () => {
    const canvas = await renderApp();
    act(() => useUiStore.getState().setSnapToGrid(false));
    const drop = createEvent.drop(
      canvas,
      payload([NODE_TYPE_MIME], JSON.stringify({ type: 'llm' })),
    );
    Object.assign(drop, { clientX: 120, clientY: 80 });
    fireEvent(canvas, drop);
    const { nodes } = workflowStore.getState();
    expect(nodes[nodes.length - 1]!.position).toEqual({ x: 121, y: 82 });
  });

  it('applies the variant config on drop, and falls back to defaults for an unknown variant', async () => {
    const canvas = await renderApp();
    const drop = (value: object) =>
      fireEvent.drop(canvas, payload([NODE_TYPE_MIME], JSON.stringify(value)));
    drop({ type: 'jev', variant: 'noul' });
    drop({ type: 'jev', variant: 'stale' });
    const [noul, stale] = workflowStore.getState().nodes.slice(-2);
    expect(noul!.type).toBe('jev');
    expect((noul!.data.config!.questions as { type: string }[]).map((q) => q.type)).toEqual([
      'noul',
    ]);
    expect(stale!.type).toBe('jev');
    expect(stale!.data.config!.questions).toEqual([]);
  });

  it('ignores unregistered types and empty payloads', async () => {
    const canvas = await renderApp();
    const before = workflowStore.getState().nodes;
    fireEvent.drop(canvas, payload([NODE_TYPE_MIME], JSON.stringify({ type: 'nope' })));
    fireEvent.drop(canvas, payload([NODE_TYPE_MIME], ''));
    expect(workflowStore.getState().nodes).toBe(before);
  });
});

describe('canvas controls', () => {
  it('renders a minimap', async () => {
    const canvas = await renderApp();
    expect(canvas.querySelector('.react-flow__minimap')).toBeInTheDocument();
  });

  it('hides the minimap and cycles its corner, remembering both', async () => {
    const canvas = await renderApp();
    fireEvent.click(screen.getByRole('button', { name: 'Move minimap' }));
    expect(useUiStore.getState().minimapPosition).toBe('bottom-left');
    expect(canvas.querySelector('.react-flow__minimap')).toHaveClass('bottom', 'left');
    // The controls move to the free corner instead of sitting under the minimap.
    expect(canvas.querySelector('.react-flow__controls')).toHaveClass('bottom', 'right');
    fireEvent.click(screen.getByRole('button', { name: 'Toggle minimap' }));
    expect(canvas.querySelector('.react-flow__minimap')).toBeNull();
    expect(canvas.querySelector('.react-flow__controls')).toHaveClass('bottom', 'left');
    expect(screen.queryByRole('button', { name: 'Move minimap' })).toBeNull();
    act(() => {
      useUiStore.setState({ minimapVisible: true, minimapPosition: 'bottom-right' });
      reloadPrefs();
    });
    expect(useUiStore.getState()).toMatchObject({
      minimapVisible: false,
      minimapPosition: 'bottom-left',
    });
  });

  it('toggles snap to grid and remembers the choice', async () => {
    await renderApp();
    const toggle = screen.getByRole('button', { name: 'Toggle snap to grid' });
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(useUiStore.getState().snapToGrid).toBe(false);
    act(() => {
      useUiStore.setState({
        snapToGrid: true,
        minimapVisible: true,
        minimapPosition: 'bottom-right',
      });
      reloadPrefs();
    });
    expect(useUiStore.getState().snapToGrid).toBe(false);
  });

  it('falls back to on when the stored preference is corrupt', () => {
    localStorage.setItem('wfd:ui-prefs', '{nope');
    reloadPrefs();
    expect(useUiStore.getState().snapToGrid).toBe(true);
    localStorage.setItem('wfd:ui-prefs', '{"snapToGrid":"yes"}');
    reloadPrefs();
    expect(useUiStore.getState().snapToGrid).toBe(true);
  });
});

describe('dropping a workflow file', () => {
  const fileDrop = (canvas: HTMLElement, file: File) => {
    const drop = createEvent.drop(canvas, {
      dataTransfer: { types: ['Files'], files: [file], getData: () => '' },
    });
    fireEvent(canvas, drop);
    return drop;
  };

  async function renderImportApp() {
    const view = renderWithStore(
      <div style={{ width: 800, height: 600 }}>
        <App />
      </div>,
    );
    await act(async () => {});
    return view.container.querySelector('.react-flow') as HTMLElement;
  }

  it('imports a valid workflow', async () => {
    const canvas = await renderImportApp();
    const def = { ...fixtureDefinition(), id: 'wf_dropped', name: 'Dropped one' };
    const drop = fileDrop(
      canvas,
      new File([serializeWorkflow(def)], 'x.workflow.json', { type: 'application/json' }),
    );
    expect(drop.defaultPrevented).toBe(true);
    await waitFor(() => expect(workflowStore.getState().name).toBe('Dropped one'));
  });

  it('shows the error dialog for invalid JSON', async () => {
    const canvas = await renderImportApp();
    fileDrop(canvas, new File(['{nope'], 'bad.json', { type: 'application/json' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('ignores files that are not JSON', async () => {
    const canvas = await renderImportApp();
    const drop = fileDrop(canvas, new File(['x'], 'pic.png', { type: 'image/png' }));
    expect(drop.defaultPrevented).toBe(false);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows a drop hint while files are dragged over the canvas', async () => {
    const canvas = await renderImportApp();
    const zone = canvas.closest('[data-connection]') as HTMLElement;
    fireEvent.dragEnter(zone, { dataTransfer: { types: ['Files'] } });
    fireEvent.dragEnter(canvas, { dataTransfer: { types: ['Files'] } });
    fireEvent.dragLeave(canvas, { dataTransfer: { types: ['Files'] } });
    expect(zone).toHaveAttribute('data-file-drag', 'true');
    fireEvent.dragLeave(zone, { dataTransfer: { types: ['Files'] } });
    expect(zone).not.toHaveAttribute('data-file-drag');
  });
});

describe('Editor context menu and notices', () => {
  it('opens the canvas menu on right-click of the pane and suppresses the native menu', async () => {
    const canvas = await renderApp();
    const pane = canvas.querySelector('.react-flow__pane') as HTMLElement;
    const event = createEvent.contextMenu(pane, { clientX: 40, clientY: 50 });
    fireEvent(pane, event);
    expect(event.defaultPrevented).toBe(true);
    expect(useUiStore.getState().contextMenu).toMatchObject({
      x: 40,
      y: 50,
      target: { kind: 'pane' },
    });
    expect(screen.getByRole('menu', { name: 'Canvas actions' })).toBeInTheDocument();
  });

  it('right-clicking a node selects it unless it is already selected', async () => {
    act(() => loadFixture());
    const canvas = await renderApp();
    const ids = workflowStore.getState().nodes.map((n) => n.id);
    act(() => workflowStore.getState().selectNodes(ids.slice(0, 2)));
    const el = (id: string) =>
      canvas.querySelector(`.react-flow__node[data-id="${id}"]`) as HTMLElement;
    fireEvent.contextMenu(el(ids[0]!));
    expect(workflowStore.getState().nodes.filter((n) => n.selected)).toHaveLength(2);
    fireEvent.contextMenu(el(ids[2]!));
    expect(
      workflowStore
        .getState()
        .nodes.filter((n) => n.selected)
        .map((n) => n.id),
    ).toEqual([ids[2]]);
    expect(useUiStore.getState().contextMenu?.target).toEqual({ kind: 'node', id: ids[2] });
  });

  it('shows the notice region', async () => {
    await renderApp();
    act(() => useUiStore.getState().showNotice('Copied'));
    expect(screen.getByText('Copied').closest('[role="status"]')).toHaveAttribute(
      'aria-live',
      'polite',
    );
    act(() => useUiStore.getState().clearNotice());
  });
});

describe('accessible names', () => {
  it('labels a workflow node with its type, name and summary, updating when the label changes', () => {
    loadFixture();
    expect(ariaLabelForNode(node('llm1'))).toBe(
      'LLM: Draft escalation, anthropic · claude-sonnet-5',
    );
    expect(ariaLabelForNode(node('input1'))).toBe('Input: input1, ticket');
    act(() => workflowStore.getState().updateNodeMeta('llm1', { label: 'Escalate' }));
    expect(ariaLabelForNode(node('llm1'))).toBe('LLM: Escalate, anthropic · claude-sonnet-5');
  });

  it('labels a group by its title, falling back for an empty one', () => {
    loadFixture();
    const groupId = workflowStore.getState().groupNodes(['jev1', 'llm1'])!;
    expect(ariaLabelForNode(node(groupId))).toBe('Group: Group');
    act(() => workflowStore.getState().updateAnnotation(groupId, { title: '' }));
    expect(ariaLabelForNode(node(groupId))).toBe('Group: Untitled group');
    act(() => workflowStore.getState().updateAnnotation(groupId, { title: 'Triage' }));
    expect(ariaLabelForNode(node(groupId))).toBe('Group: Triage');
  });

  it('labels a note by its first words, or just "Note" when empty', () => {
    act(() => workflowStore.getState().reset());
    const id = workflowStore.getState().addNote({ x: 0, y: 0 });
    expect(ariaLabelForNode(node(id))).toBe('Note');
    act(() =>
      workflowStore
        .getState()
        .updateAnnotation(id, { text: 'Retries live in the caller, not here.' }),
    );
    expect(ariaLabelForNode(node(id))).toBe('Note: Retries live in the caller, not…');
  });

  it('labels an edge with its ports, its own label and a branch suffix', () => {
    loadFixture();
    const { edges } = workflowStore.getState();
    expect(
      ariaLabelForEdge(
        edges.find((e) => e.id === 'e1')!,
        workflowStore.getState().nodes,
      ),
    ).toBe('Edge from input1 (out) to Classify (in)');
    expect(
      ariaLabelForEdge(
        edges.find((e) => e.id === 'e2')!,
        workflowStore.getState().nodes,
      ),
    ).toBe(
      'Edge from Classify (urgency: High) to Draft escalation (in), urgency: High branch, labeled "high"',
    );
  });

  it('renders the derived aria-label on the node element', async () => {
    loadFixture();
    const canvas = await renderApp();
    expect(canvas.querySelector('.react-flow__node[data-id="llm1"]')).toHaveAttribute(
      'aria-label',
      'LLM: Draft escalation, anthropic · claude-sonnet-5',
    );
  });
});

describe('focus follow-through', () => {
  const afterRaf = () => new Promise((resolve) => requestAnimationFrame(resolve));
  const newNodeId = (before: string[]) =>
    workflowStore
      .getState()
      .nodes.map((n) => n.id)
      .find((id) => !before.includes(id))!;

  it('focuses the node added by clicking a palette entry', async () => {
    const canvas = await renderApp();
    const before = workflowStore.getState().nodes.map((n) => n.id);
    fireEvent.click(screen.getByRole('button', { name: 'Output' }));
    await act(afterRaf);
    const id = newNodeId(before);
    expect(canvas.querySelector(`.react-flow__node[data-id="${id}"]`)).toHaveFocus();
  });

  it('focuses the node added from the canvas context menu', async () => {
    const canvas = await renderApp();
    const before = workflowStore.getState().nodes.map((n) => n.id);
    fireEvent.contextMenu(canvas.querySelector('.react-flow__pane')!, { clientX: 10, clientY: 20 });
    fireEvent.click(screen.getByRole('menuitem', { name: /Add node here/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Output' }));
    await act(afterRaf);
    const id = newNodeId(before);
    expect(canvas.querySelector(`.react-flow__node[data-id="${id}"]`)).toHaveFocus();
  });

  it('focuses the first duplicated node', async () => {
    loadFixture();
    const canvas = await renderApp();
    act(() => workflowStore.getState().selectNodes(['llm1']));
    const before = workflowStore.getState().nodes.map((n) => n.id);
    fireEvent.keyDown(document.body, { key: 'd', ctrlKey: true });
    await act(afterRaf);
    const id = newNodeId(before);
    expect(canvas.querySelector(`.react-flow__node[data-id="${id}"]`)).toHaveFocus();
  });

  it('focuses the first pasted node', async () => {
    loadFixture();
    const canvas = await renderApp();
    act(() => workflowStore.getState().selectNodes(['llm1']));
    fireEvent.contextMenu(canvas.querySelector(`.react-flow__node[data-id="llm1"]`)!);
    fireEvent.click(screen.getByRole('menuitem', { name: /Copy(?! id)/ }));
    const before = workflowStore.getState().nodes.map((n) => n.id);
    fireEvent.contextMenu(canvas.querySelector('.react-flow__pane')!, { clientX: 10, clientY: 20 });
    fireEvent.click(screen.getByRole('menuitem', { name: /Paste/ }));
    await act(afterRaf);
    const id = newNodeId(before);
    expect(canvas.querySelector(`.react-flow__node[data-id="${id}"]`)).toHaveFocus();
  });
});

describe('annotations in the editor', () => {
  it('Mod+G groups the selection and Mod+Shift+G ungroups it', async () => {
    await renderApp();
    loadFixture();
    act(() => workflowStore.getState().selectNodes(['jev1', 'llm1']));
    fireEvent.keyDown(document.body, { key: 'g', ctrlKey: true });
    const group = workflowStore.getState().nodes.find((n) => n.type === 'group')!;
    expect(group).toBeDefined();
    expect(workflowStore.getState().nodes.find((n) => n.id === 'jev1')!.parentId).toBe(group.id);
    fireEvent.keyDown(document.body, { key: 'g', ctrlKey: true, shiftKey: true });
    expect(workflowStore.getState().nodes.some((n) => n.type === 'group')).toBe(false);
  });

  it('adds a note from the palette and the toolbar', async () => {
    await renderApp();
    act(() => workflowStore.getState().reset());
    fireEvent.click(screen.getByRole('button', { name: 'Note' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add note' }));
    expect(workflowStore.getState().nodes.filter((n) => n.type === 'note')).toHaveLength(2);
    expect(workflowStore.getState().getDefinition().nodes).toEqual([]);
  });

  it('adds a note from the canvas context menu', async () => {
    const canvas = await renderApp();
    act(() => workflowStore.getState().reset());
    fireEvent.contextMenu(canvas.querySelector('.react-flow__pane')!, { clientX: 10, clientY: 20 });
    fireEvent.click(screen.getByRole('menuitem', { name: /Add note here/ }));
    expect(workflowStore.getState().nodes.filter((n) => n.type === 'note')).toHaveLength(1);
  });

  it('renders a note, edits it in place and commits on Escape', async () => {
    await renderApp();
    act(() => {
      workflowStore.getState().reset();
      workflowStore.getState().addNote({ x: 0, y: 0 });
    });
    const note = document.querySelector('[data-annotation="note"]')!;
    expect(note).toHaveTextContent('Double-click to write a note');
    fireEvent.doubleClick(note);
    const area = screen.getByLabelText('Note text');
    fireEvent.change(area, { target: { value: 'Retries live in the caller.' } });
    fireEvent.keyDown(area, { key: 'Escape' });
    expect(document.querySelector('[data-annotation="note"]')).toHaveTextContent(
      'Retries live in the caller.',
    );
    expect(workflowStore.getState().getDefinition().annotations[0]).toMatchObject({
      text: 'Retries live in the caller.',
    });
  });

  it('edits a group title in place', async () => {
    await renderApp();
    loadFixture();
    act(() => void workflowStore.getState().groupNodes(['jev1', 'llm1']));
    fireEvent.doubleClick(
      within(document.querySelector('.react-flow') as HTMLElement).getByText('Group'),
    );
    const input = screen.getByLabelText('Group title');
    fireEvent.change(input, { target: { value: 'Triage' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(workflowStore.getState().getDefinition().annotations[0]).toMatchObject({
      title: 'Triage',
    });
  });

  it('the inspector edits a selected note and colour', async () => {
    await renderApp();
    act(() => {
      workflowStore.getState().reset();
      workflowStore.getState().addNote({ x: 0, y: 0 });
    });
    fireEvent.change(screen.getByLabelText('Text'), { target: { value: 'hi' } });
    fireEvent.click(screen.getByRole('radio', { name: 'green' }));
    expect(workflowStore.getState().getDefinition().annotations[0]).toMatchObject({
      text: 'hi',
      color: 'green',
    });
  });
});

describe('Editor first layout', () => {
  const place = (positions: Record<string, { x: number; y: number }>) => {
    loadFixture();
    act(() => {
      workflowStore.setState({
        nodes: workflowStore
          .getState()
          .nodes.map((n) => ({ ...n, position: positions[n.id] ?? n.position })),
      });
    });
  };
  const ids = () => workflowStore.getState().nodes.map((n) => n.id);

  it('lays out a graph whose nodes all share one position', async () => {
    loadFixture();
    place(Object.fromEntries(ids().map((id) => [id, { x: 0, y: 0 }])));
    await renderApp();
    await waitFor(() => expect(computeLayout).toHaveBeenCalled());
  });

  it('lays out a graph where only some nodes lack a position', async () => {
    loadFixture();
    const [first, second, ...rest] = ids();
    place({
      [first!]: { x: 0, y: 0 },
      [second!]: { x: 0, y: 0 },
      ...Object.fromEntries(rest.map((id, i) => [id, { x: 300 * (i + 1), y: 200 }])),
    });
    await renderApp();
    await waitFor(() => expect(computeLayout).toHaveBeenCalled());
  });

  it('leaves a graph alone when every node has its own position', async () => {
    place(Object.fromEntries(ids().map((id, i) => [id, { x: 300 * i, y: 100 }])));
    await renderApp();
    expect(computeLayout).not.toHaveBeenCalled();
  });
});
