import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReactFlowProvider } from '@xyflow/react';

import { loadFixture } from '../inspector/inspectorTestUtils';
import NodeSearchDialog from './NodeSearchDialog';
import { setMacOverride } from '../shared/shortcuts';
import ShortcutsDialog from '../dialogs/ShortcutsDialog';
import { useUiStore } from '../uiStore';
import { useShortcuts } from '../hooks/useShortcuts';
import { renderWithStore, workflowStore } from '../editorTestUtils';

const fitView = vi.fn();
vi.mock('@xyflow/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@xyflow/react')>();
  return { ...actual, useReactFlow: () => ({ ...actual.useReactFlow(), fitView }) };
});

function Harness() {
  useShortcuts();
  return (
    <>
      <input aria-label="outside field" />
      <NodeSearchDialog />
      <ShortcutsDialog />
    </>
  );
}
const mount = () =>
  renderWithStore(
    <ReactFlowProvider>
      <Harness />
    </ReactFlowProvider>,
  );
const selected = () =>
  workflowStore
    .getState()
    .nodes.filter((n) => n.selected)
    .map((n) => n.id);
const options = () => screen.queryAllByRole('option').map((o) => o.textContent);

beforeEach(() => {
  setMacOverride(false);
  fitView.mockClear();
  loadFixture();
  act(() => useUiStore.setState({ searchOpen: false, shortcutsOpen: false }));
});
afterEach(() => setMacOverride(undefined));

describe('NodeSearchDialog', () => {
  it('opens on Mod+K, including from a text field, and toggles closed', () => {
    mount();
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.keyDown(screen.getByLabelText('outside field'), { key: 'k', ctrlKey: true });
    expect(screen.getByRole('dialog', { name: 'Search nodes' })).toBeInTheDocument();
    expect(screen.getByRole('combobox')).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'k', ctrlKey: true });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('does not open over another dialog', () => {
    mount();
    act(() => useUiStore.setState({ shortcutsOpen: true }));
    fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true });
    expect(useUiStore.getState().searchOpen).toBe(false);
  });

  it('lists all nodes for an empty query and filters live', async () => {
    act(() => useUiStore.setState({ searchOpen: true }));
    mount();
    expect(options()).toHaveLength(workflowStore.getState().nodes.length);
    await userEvent.type(screen.getByRole('combobox'), 'escal');
    expect(options()).toHaveLength(1);
    expect(options()[0]).toContain('Draft escalation');
    expect(options()[0]).toContain('llm1');
  });

  it('shows the empty state', async () => {
    act(() => useUiStore.setState({ searchOpen: true }));
    mount();
    await userEvent.type(screen.getByRole('combobox'), 'nothingmatchesthis');
    expect(screen.getByText('No nodes match')).toBeInTheDocument();
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('moves with the arrow keys and jumps on Enter', async () => {
    act(() => useUiStore.setState({ searchOpen: true }));
    mount();
    const input = screen.getByRole('combobox');
    expect(screen.getAllByRole('option')[0]).toHaveAttribute('aria-selected', 'true');
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getAllByRole('option')[1]).toHaveAttribute('aria-selected', 'true');
    expect(input).toHaveAttribute('aria-activedescendant', screen.getAllByRole('option')[1]!.id);
    await userEvent.keyboard('{End}');
    expect(screen.getAllByRole('option').slice(-1)[0]).toHaveAttribute('aria-selected', 'true');
    await userEvent.keyboard('{Home}{Enter}');
    const first = workflowStore.getState().nodes[0]!.id;
    expect(selected()).toEqual([first]);
    expect(fitView).toHaveBeenCalledWith(expect.objectContaining({ nodes: [{ id: first }] }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('jumps on click and closes on Escape', async () => {
    act(() => useUiStore.setState({ searchOpen: true }));
    mount();
    await userEvent.click(screen.getByRole('option', { name: /Classify/ }));
    expect(selected()).toEqual(['jev1']);
    act(() => useUiStore.setState({ searchOpen: true }));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(selected()).toEqual(['jev1']);
  });

  it('does nothing on Enter for a vanished node', async () => {
    act(() => useUiStore.setState({ searchOpen: true }));
    mount();
    await userEvent.type(screen.getByRole('combobox'), 'Draft escalation');
    expect(options()).toHaveLength(1);
    act(() => workflowStore.getState().removeNodes(['llm1']));
    expect(screen.getByText('No nodes match')).toBeInTheDocument();
    await userEvent.keyboard('{Enter}');
    expect(fitView).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('supports is:error tokens', async () => {
    act(() => {
      useUiStore.setState({ searchOpen: true });
      workflowStore.getState().updateNodeConfig('out_low', { value: '{{missing.path}}' });
    });
    mount();
    const errors = workflowStore.getState().issues.filter((i) => i.level === 'error' && i.nodeId);
    const withErrors = new Set(errors.map((i) => i.nodeId));
    await userEvent.type(screen.getByRole('combobox'), 'is:error');
    expect(options()).toHaveLength(withErrors.size);
  });
});

describe('NodeSearchDialog edge cases', () => {
  it('keeps the keys harmless when nothing matches, and ArrowUp wraps to the last hit', async () => {
    act(() => useUiStore.setState({ searchOpen: true }));
    mount();
    const input = screen.getByRole('combobox');
    await userEvent.keyboard('{ArrowUp}');
    const all = screen.getAllByRole('option');
    expect(all[all.length - 1]).toHaveAttribute('aria-selected', 'true');
    await userEvent.type(input, 'nothingmatchesthis');
    await userEvent.keyboard('{ArrowDown}{ArrowUp}');
    expect(screen.queryAllByRole('option')).toHaveLength(0);
  });

  it('lists a node of an unknown type with a placeholder icon, and marks warnings', () => {
    act(() => {
      useUiStore.setState({ searchOpen: true });
      workflowStore.setState({
        nodes: [
          ...workflowStore.getState().nodes,
          {
            id: 'mystery1',
            type: 'mystery',
            position: { x: 0, y: 0 },
            data: { config: {}, join: 'any' },
          },
        ],
        issues: [{ level: 'warning', code: 'x', message: 'careful', nodeId: 'llm1' }],
      } as never);
    });
    mount();
    const mystery = screen.getByRole('option', { name: /mystery1/ });
    expect(mystery).toHaveTextContent('?');
    expect(screen.getByRole('img', { name: 'Has warnings' })).toBeInTheDocument();
  });
});
