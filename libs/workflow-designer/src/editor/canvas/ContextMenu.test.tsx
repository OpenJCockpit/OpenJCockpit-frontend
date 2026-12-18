import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReactFlowProvider } from '@xyflow/react';

import { memoryClipboard } from './clipboard';
import ContextMenu from './ContextMenu';
import { loadFixture } from '../inspector/inspectorTestUtils';
import { setMacOverride } from '../shared/shortcuts';
import { useUiStore, type ContextMenuState } from '../uiStore';
import { renderWithStore, workflowStore } from '../editorTestUtils';

const state = () => workflowStore.getState();
const ids = () => state().nodes.map((n) => n.id);
const selected = () =>
  state()
    .nodes.filter((n) => n.selected)
    .map((n) => n.id);

const open = (target: ContextMenuState['target'], at = { x: 100, y: 80 }) =>
  act(() => useUiStore.getState().openContextMenu({ ...at, target }));
const items = () => screen.queryAllByRole('menuitem').map((i) => i.textContent);

beforeEach(() => {
  setMacOverride(false);
  memoryClipboard.set(undefined);
  act(() => {
    loadFixture();
    useUiStore.setState({ contextMenu: undefined });
  });
  renderWithStore(
    <ReactFlowProvider>
      <ContextMenu />
    </ReactFlowProvider>,
  );
});
afterEach(() => setMacOverride(undefined));

describe('ContextMenu', () => {
  it('renders nothing until opened', () => {
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('offers node actions with their shortcuts', () => {
    act(() => state().selectNodes(['llm1']));
    open({ kind: 'node', id: 'llm1' });
    expect(items()).toEqual([
      'DuplicateCtrl+D',
      'CopyCtrl+C',
      'CutCtrl+X',
      'Connect…▸',
      'Connect to…▸',
      'Rename id…',
      'Copy id',
      'DeleteBackspace / Delete',
    ]);
    expect(screen.getByRole('menu', { name: 'Node actions' })).toBeInTheDocument();
    expect(screen.getAllByRole('menuitem')[0]).toHaveFocus();
  });

  it('pluralises for a multi-selection and hides the single-node items', () => {
    act(() => state().selectNodes(['llm1', 'jev1', 'input1']));
    open({ kind: 'node' });
    expect(items().map((i) => i?.replace(/(Ctrl|Backspace).*$/, ''))).toEqual([
      'Duplicate 3 nodes',
      'Copy 3 nodes',
      'Cut 3 nodes',
      'Group selection',
      'Delete 3 nodes',
    ]);
  });

  it('runs the same actions as the shortcuts and closes', async () => {
    const user = userEvent.setup();
    act(() => state().selectNodes(['llm1']));
    const before = ids().length;
    open({ kind: 'node', id: 'llm1' });
    await user.click(screen.getByRole('menuitem', { name: /Duplicate/ }));
    expect(ids()).toHaveLength(before + 1);
    expect(screen.queryByRole('menu')).toBeNull();

    act(() => state().selectNodes(['llm1']));
    open({ kind: 'node', id: 'llm1' });
    await user.click(screen.getByRole('menuitem', { name: /Delete/ }));
    expect(ids()).not.toContain('llm1');
  });

  it('copies then pastes at the pointer', async () => {
    const user = userEvent.setup();
    act(() => state().selectNodes(['llm1']));
    open({ kind: 'node', id: 'llm1' });
    await user.click(screen.getByRole('menuitem', { name: /Copy(?! id)/ }));
    expect(memoryClipboard.get()?.nodes.map((n) => n.id)).toEqual(['llm1']);
    const before = ids().length;
    open({ kind: 'pane' });
    await user.click(screen.getByRole('menuitem', { name: /Paste/ }));
    expect(ids()).toHaveLength(before + 1);
  });

  it('cut removes the node and keeps it for paste', async () => {
    const user = userEvent.setup();
    act(() => state().selectNodes(['llm1']));
    open({ kind: 'node', id: 'llm1' });
    await user.click(screen.getByRole('menuitem', { name: /Cut/ }));
    expect(ids()).not.toContain('llm1');
    expect(memoryClipboard.get()).toBeDefined();
  });

  it('copies the id and confirms with a notice', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: write },
      configurable: true,
    });
    act(() => state().selectNodes(['llm1']));
    open({ kind: 'node', id: 'llm1' });
    fireEvent.click(screen.getByRole('menuitem', { name: 'Copy id' }));
    await act(async () => {});
    expect(write).toHaveBeenCalledWith('llm1');
    expect(useUiStore.getState().notice?.text).toBe('Copied');

    write.mockRejectedValue(new Error('denied'));
    open({ kind: 'node', id: 'llm1' });
    fireEvent.click(screen.getByRole('menuitem', { name: 'Copy id' }));
    await act(async () => {});
    expect(useUiStore.getState().notice?.text).toBe('Could not copy');
  });

  it('renames an id inline, showing why a bad one is refused', async () => {
    const user = userEvent.setup();
    act(() => state().selectNodes(['llm1']));
    open({ kind: 'node', id: 'llm1' });
    await user.click(screen.getByRole('menuitem', { name: 'Rename id…' }));
    const input = screen.getByLabelText('Node id');
    expect(input).toHaveValue('llm1');
    await user.clear(input);
    await user.type(input, 'Bad Id{Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent('lowercase letters');
    await user.clear(input);
    await user.type(input, 'jev1{Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent('Another node already uses this id.');
    await user.clear(input);
    await user.type(input, 'drafter{Enter}');
    expect(ids()).toContain('drafter');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.queryByLabelText('Node id')).toBeNull();
  });

  it('edits and clears an edge label, and deletes the edge', async () => {
    const user = userEvent.setup();
    const edgeId = state().edges[0]!.id;
    open({ kind: 'edge', id: edgeId });
    expect(items().map((i) => i?.replace(/Backspace.*$/, ''))).toEqual(['Edit label…', 'Delete']);
    await user.click(screen.getByRole('menuitem', { name: 'Edit label…' }));
    await user.type(screen.getByLabelText('Edge label'), 'hello{Enter}');
    expect(state().edges.find((e) => e.id === edgeId)?.label).toBe('hello');

    open({ kind: 'edge', id: edgeId });
    await user.click(screen.getByRole('menuitem', { name: 'Edit label…' }));
    await user.clear(screen.getByLabelText('Edge label'));
    await user.keyboard('{Enter}');
    expect(state().edges.find((e) => e.id === edgeId)?.label).toBeUndefined();

    act(() => state().selectEdges([edgeId]));
    open({ kind: 'edge', id: edgeId });
    await user.click(screen.getByRole('menuitem', { name: /Delete/ }));
    expect(state().edges.some((e) => e.id === edgeId)).toBe(false);
  });

  it('offers "Connect…" only with an out-port and a compatible node, and "Connect to…" only with an in-port', () => {
    act(() => state().selectNodes(['out_high'])); // output: in-port only, no out-port
    open({ kind: 'node', id: 'out_high' });
    expect(items()).not.toContain('Connect…▸');
    expect(items()).toContain('Connect to…▸');

    // An out-port with no other node in the graph at all: nothing to connect to, so the entry disappears.
    act(() =>
      state().removeNodes(
        state()
          .nodes.filter((n) => n.id !== 'llm1')
          .map((n) => n.id),
      ),
    );
    open({ kind: 'node', id: 'llm1' });
    expect(items()).not.toContain('Connect…▸');
    expect(items()).not.toContain('Connect to…▸');
  });

  // jev1 has three out ports (default 'out' plus the two urgency branches), each its own group in the
  // submenu; several groups can offer the same target ("Draft escalation"), so scope to one group's list.
  const portGroup = (heading: string) =>
    within(
      screen
        .getByText(heading, { selector: '[role="presentation"]' })
        .parentElement!.querySelector('ul')!,
    );

  it('connects from a port group through to a target, and shows a refused pairing disabled with its reason', async () => {
    const user = userEvent.setup();
    const before = state().edges.length;
    open({ kind: 'node', id: 'jev1' });
    await user.click(screen.getByRole('menuitem', { name: /Connect…/ }));
    expect(screen.getByText('out', { selector: '[role="presentation"]' })).toBeInTheDocument();
    expect(
      screen.getByText('urgency: High', { selector: '[role="presentation"]' }),
    ).toBeInTheDocument();
    // Under the default "out" port, "Draft escalation" (llm1) is a single-in-port leaf: click connects directly.
    await user.click(portGroup('out').getByRole('menuitem', { name: 'Draft escalation' }));
    expect(state().edges).toHaveLength(before + 1);
    expect(state().edges[state().edges.length - 1]).toMatchObject({
      source: 'jev1',
      sourceHandle: 'out',
      target: 'llm1',
      targetHandle: 'in',
    });
    expect(screen.queryByRole('menu')).toBeNull();

    // urgency.high -> llm1.in already exists (from the fixture), so it's offered disabled with why.
    open({ kind: 'node', id: 'jev1' });
    await user.click(screen.getByRole('menuitem', { name: /Connect…/ }));
    const refused = portGroup('urgency: High').getByRole('menuitem', { name: 'Draft escalation' });
    expect(refused).toHaveAttribute('aria-disabled', 'true');
    expect(refused).toHaveAttribute('title', 'These two ports are already connected.');
  });

  it('refocuses the node the connection was started from', async () => {
    const user = userEvent.setup();
    const fakeCanvas = document.createElement('div');
    fakeCanvas.innerHTML = '<div class="react-flow__node" data-id="jev1" tabindex="0"></div>';
    document.body.appendChild(fakeCanvas);
    open({ kind: 'node', id: 'jev1' });
    await user.click(screen.getByRole('menuitem', { name: /Connect…/ }));
    await user.click(portGroup('out').getByRole('menuitem', { name: 'Draft escalation' }));
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(document.querySelector('.react-flow__node[data-id="jev1"]')).toHaveFocus();
    fakeCanvas.remove();
  });

  it('offers "Connect to…" as the mirror image from an in-port', async () => {
    const user = userEvent.setup();
    const before = state().edges.length;
    open({ kind: 'node', id: 'out_high' }); // output: one in-port ('in')
    await user.click(screen.getByRole('menuitem', { name: /Connect to…/ }));
    // llm1 already feeds out_high, so it must be offered disabled.
    const llmItem = screen.getByRole('menuitem', { name: 'Draft escalation' });
    expect(llmItem).toHaveAttribute('aria-disabled', 'true');
    expect(llmItem).toHaveAttribute('title', 'These two ports are already connected.');
    await user.click(screen.getByRole('menuitem', { name: 'Classify' })); // jev1 has 3 out ports -> its own submenu
    await user.click(screen.getByRole('menuitem', { name: 'urgency: Low' }));
    expect(state().edges).toHaveLength(before + 1);
    expect(state().edges[state().edges.length - 1]).toMatchObject({
      source: 'jev1',
      sourceHandle: 'urgency.low',
      target: 'out_high',
      targetHandle: 'in',
    });
  });

  it('canvas menu lists canvas actions and disables Paste with an empty clipboard', () => {
    open({ kind: 'pane' });
    expect(items().map((i) => i?.replace(/(Ctrl|Shift|F$).*$/, ''))).toEqual([
      'Add node here▸',
      'Add note here',
      'Paste',
      'Auto layout',
      'Fit view',
      'Select all',
    ]);
    expect(screen.getByRole('menuitem', { name: /Paste/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('adds a node at the pointer from the submenu, grouped like the palette', async () => {
    const user = userEvent.setup();
    open({ kind: 'pane' });
    await user.click(screen.getByRole('menuitem', { name: /Add node here/ }));
    expect(screen.getByText('Input / Output')).toBeInTheDocument();
    expect(screen.getByText('LLM')).toBeInTheDocument();
    const before = ids().length;
    await user.click(screen.getByRole('menuitem', { name: 'Output' }));
    expect(ids()).toHaveLength(before + 1);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('selects all from the canvas menu', async () => {
    const user = userEvent.setup();
    act(() => state().clearSelection());
    open({ kind: 'pane' });
    await user.click(screen.getByRole('menuitem', { name: /Select all/ }));
    expect(selected()).toHaveLength(ids().length);
  });

  it('navigates with the arrow keys, Home and End, and opens the submenu with Right', async () => {
    const user = userEvent.setup();
    open({ kind: 'pane' });
    const menuItems = screen.getAllByRole('menuitem');
    expect(menuItems[0]).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: /Add note here/ })).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: /Auto layout/ })).toHaveFocus(); // Paste is disabled, and skipped
    await user.keyboard('{End}');
    expect(screen.getByRole('menuitem', { name: /Select all/ })).toHaveFocus();
    await user.keyboard('{Home}{ArrowRight}');
    expect(screen.getByRole('menuitem', { name: 'Input' })).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(screen.queryByRole('menuitem', { name: 'Input' })).toBeNull();
    expect(screen.getByRole('menu', { name: 'Canvas actions' })).toBeInTheDocument();
  });

  it('closes on Escape, outside click and window blur', async () => {
    const user = userEvent.setup();
    open({ kind: 'pane' });
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    open({ kind: 'pane' });
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('menu')).toBeNull();
    open({ kind: 'pane' });
    fireEvent.blur(window);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('closes when the workflow changes under it, but not on selection changes', () => {
    open({ kind: 'node', id: 'llm1' });
    act(() => state().selectNodes(['jev1']));
    expect(screen.getByRole('menu')).toBeInTheDocument();
    act(() => state().removeNodes(['llm1']));
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('returns focus to where it was', () => {
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    outside.focus();
    open({ kind: 'pane' });
    expect(screen.getAllByRole('menuitem')[0]).toHaveFocus();
    act(() => useUiStore.getState().closeContextMenu());
    expect(outside).toHaveFocus();
    outside.remove();
  });
});

describe('ContextMenu edge cases', () => {
  it('offers Ungroup when a group is selected', () => {
    const groupId = state().groupNodes(['jev1', 'llm1'])!;
    act(() => state().selectNodes([groupId]));
    open({ kind: 'node', id: groupId });
    expect(items().some((i) => i?.startsWith('Ungroup'))).toBe(true);
  });

  it('offers no connect items for a node whose type is unknown', () => {
    act(() =>
      workflowStore.setState({
        nodes: [
          ...state().nodes,
          {
            id: 'mystery1',
            type: 'mystery',
            position: { x: 0, y: 0 },
            data: { config: {}, join: 'any' },
          },
        ],
      }),
    );
    open({ kind: 'node', id: 'mystery1' });
    expect(items().some((i) => i?.startsWith('Connect'))).toBe(false);
    expect(items()).toContain('Rename id…');
  });

  it('offers no "Connect to…" for a node without an in-port', () => {
    open({ kind: 'node', id: 'input1' });
    expect(items()).toContain('Connect…▸');
    expect(items()).not.toContain('Connect to…▸');
  });

  it('says so when the clipboard is unavailable for Copy id', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    act(() => state().selectNodes(['llm1']));
    open({ kind: 'node', id: 'llm1' });
    fireEvent.click(screen.getByRole('menuitem', { name: 'Copy id' }));
    expect(useUiStore.getState().notice?.text).toBe('Could not copy');
  });

  it('adds nothing and announces nothing when the store refuses the node', async () => {
    const user = userEvent.setup();
    workflowStore.setState({ addNode: () => undefined });
    useUiStore.getState().clearNotice();
    open({ kind: 'pane' });
    await user.click(screen.getByRole('menuitem', { name: /Add node here/ }));
    const before = ids().length;
    await user.click(screen.getByRole('menuitem', { name: 'Output' }));
    expect(ids()).toHaveLength(before);
    expect(useUiStore.getState().notice).toBeUndefined();
  });

  it('does not run a disabled item when it is clicked', () => {
    open({ kind: 'pane' });
    const paste = screen.getByRole('menuitem', { name: /Paste/ });
    fireEvent.click(paste);
    expect(screen.getByRole('menu', { name: 'Canvas actions' })).toBeInTheDocument();
  });

  it('keeps focus off the page when the element it came from is gone', () => {
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    outside.focus();
    open({ kind: 'pane' });
    outside.remove();
    act(() => useUiStore.getState().closeContextMenu());
    expect(outside).not.toHaveFocus();
  });

  it('edits an id that disappears from under it, and an edge label for an unnamed edge', async () => {
    const user = userEvent.setup();
    act(() => state().selectNodes(['llm1']));
    open({ kind: 'node' });
    await user.click(screen.getByRole('menuitem', { name: 'Rename id…' }));
    act(() => state().selectNodes(['llm1', 'jev1']));
    await user.type(screen.getByLabelText('Node id'), '{Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent('no longer exists');
    act(() => useUiStore.getState().closeContextMenu());

    open({ kind: 'edge' });
    await user.click(screen.getByRole('menuitem', { name: 'Edit label…' }));
    expect(screen.getByLabelText('Edge label')).toHaveValue('');
  });

  it('closes the inline editor on Escape, and ignores other keys', async () => {
    const user = userEvent.setup();
    act(() => state().selectNodes(['llm1']));
    open({ kind: 'node', id: 'llm1' });
    await user.click(screen.getByRole('menuitem', { name: 'Rename id…' }));
    await user.keyboard('x');
    expect(screen.getByLabelText('Node id')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByLabelText('Node id')).toBeNull();
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('prevents the native context menu on the menu itself', () => {
    open({ kind: 'pane' });
    const menu = screen.getByRole('menu', { name: 'Canvas actions' });
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    menu.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it('wraps with ArrowUp, ignores ArrowLeft at the top level and unrelated keys, and Escape in a submenu only closes it', async () => {
    const user = userEvent.setup();
    open({ kind: 'pane' });
    await user.keyboard('{ArrowUp}');
    expect(screen.getByRole('menuitem', { name: /Select all/ })).toHaveFocus();
    await user.keyboard('{ArrowLeft}a');
    expect(screen.getByRole('menu', { name: 'Canvas actions' })).toBeInTheDocument();
    await user.keyboard('{Home}{ArrowRight}');
    expect(screen.getByRole('menuitem', { name: 'Input' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menuitem', { name: 'Input' })).toBeNull();
    expect(screen.getByRole('menu', { name: 'Canvas actions' })).toBeInTheDocument();
  });

  it('ignores ArrowRight on an item without a submenu', async () => {
    const user = userEvent.setup();
    open({ kind: 'pane' });
    await user.keyboard('{ArrowDown}{ArrowRight}');
    expect(screen.getByRole('menuitem', { name: /Add note here/ })).toHaveFocus();
  });

  it('does not move focus in a submenu where every item is refused', async () => {
    const user = userEvent.setup();
    act(() =>
      state().removeNodes(
        state()
          .nodes.filter((n) => n.id !== 'llm1' && n.id !== 'out_high')
          .map((n) => n.id),
      ),
    );
    open({ kind: 'node', id: 'out_high' });
    await user.click(screen.getByRole('menuitem', { name: /Connect to…/ }));
    const refused = screen.getByRole('menuitem', { name: 'Draft escalation' });
    expect(refused).toHaveAttribute('aria-disabled', 'true');
    refused.focus();
    await user.keyboard('{ArrowDown}');
    expect(refused).toHaveFocus();
  });
});
