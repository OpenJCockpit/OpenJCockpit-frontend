import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReactFlowProvider } from '@xyflow/react';

import { createRegistry, registry } from '../../registry';
import { selectSelectedNodeId } from '../../store';
import { NODE_TYPE_MIME } from '../canvas/dnd';
import Palette from './Palette';
import { renderWithStore, workflowStore } from '../editorTestUtils';

beforeEach(() => act(() => workflowStore.getState().reset()));

const button = (label: string) => screen.getByRole('button', { name: new RegExp(label) });

const renderPalette = (props: Parameters<typeof Palette>[0] = {}) =>
  renderWithStore(
    <ReactFlowProvider>
      <Palette allowedTypes={null} {...props} />
    </ReactFlowProvider>,
  );

const entryCount = (r = registry) =>
  r.list().reduce((n, t) => n + (t.variants?.length || 1), 0) +
  r.annotations().filter((a) => a.palette).length;
const lastNode = () => workflowStore.getState().nodes.slice(-1)[0];
const questionTypes = (n: { data: { config?: Record<string, unknown> } }) =>
  (n.data.config!.questions as { type: string }[]).map((q) => q.type);

describe('Palette', () => {
  it('offers only the v1 node types by default', () => {
    renderPalette({ allowedTypes: undefined });
    const palette = screen.getByRole('complementary', { name: 'Node palette' });
    expect(
      within(palette)
        .getAllByRole('heading')
        .map((h) => h.textContent),
    ).toEqual(['Input / Output', 'LLM', 'Logic', 'Tools', 'Annotations']);
    expect(screen.queryByRole('button', { name: /Prompt/ })).toBeNull();
    expect(screen.getByRole('button', { name: /Agent/ })).toBeTruthy();
  });

  it('renders LLM and JEV sections with the five entries and no AI section', () => {
    renderPalette();
    const palette = screen.getByRole('complementary', { name: 'Node palette' });
    expect(within(palette).getAllByRole('button')).toHaveLength(entryCount() + 1); // + collapse toggle
    expect(
      within(palette)
        .getAllByRole('heading')
        .map((h) => h.textContent),
    ).toEqual(['Input / Output', 'LLM', 'JEV', 'Logic', 'Data', 'Tools', 'Annotations']);
    expect(screen.queryByRole('heading', { name: 'AI' })).toBeNull();
    for (const label of ['Agent', 'Prompt', 'Choice', 'Score', 'Noul']) {
      expect(button(label)).toBeInTheDocument();
    }
  });

  it('renders only what a small registry holds', () => {
    const [input, output] = registry.list().filter((t) => t.category === 'io');
    renderPalette({ registry: createRegistry([input!, output!], registry.fallback) });
    expect(screen.getAllByRole('button')).toHaveLength(3); // 2 types + collapse toggle
  });

  it('collapses and expands its body', async () => {
    renderPalette();
    const toggle = screen.getByRole('button', { name: 'Collapse node palette' });
    await userEvent.click(toggle);
    expect(screen.queryByRole('heading', { name: 'LLM' })).toBeNull();
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(toggle);
    expect(screen.getByRole('heading', { name: 'LLM' })).toBeVisible();
  });

  it('writes the entry on dragStart', () => {
    renderPalette();
    const setData = vi.fn();
    fireEvent.dragStart(button('Score'), { dataTransfer: { setData } });
    expect(setData).toHaveBeenCalledWith(
      NODE_TYPE_MIME,
      JSON.stringify({ type: 'jev', variant: 'score' }),
    );
  });

  it('adds and selects a Prompt node with the default config on click', async () => {
    renderPalette();
    const before = workflowStore.getState().nodes.length;
    await userEvent.click(button('Prompt'));
    const { nodes } = workflowStore.getState();
    expect(nodes).toHaveLength(before + 1);
    const added = lastNode();
    expect(added!.type).toBe('llm');
    expect(added!.data.config!).toEqual(registry.get('llm')!.def.defaultConfig);
    expect(selectSelectedNodeId(workflowStore.getState())).toBe(added!.id);
  });

  it('adds an agent node', async () => {
    renderPalette();
    await userEvent.click(button('Agent'));
    expect(lastNode()!.type).toBe('agent');
    expect(lastNode()!.id).toMatch(/^agent/);
  });

  it.each([
    ['Choice', 'choice'],
    ['Score', 'score'],
    ['Noul', 'noul'],
  ])('%s adds a jev node seeded with one %s question', async (label, type) => {
    renderPalette();
    await userEvent.click(button(label));
    const added = lastNode();
    expect(added!.id).toMatch(/^jev/);
    expect(added!.type).toBe('jev');
    expect(questionTypes(added!)).toEqual([type]);
    if (type === 'choice') {
      const q = (added!.data.config!.questions as { criteria: { options: unknown[] } }[])[0];
      expect(q!.criteria.options).toHaveLength(2);
    }
  });

  it('gives two Choice clicks configs that are not the same object', async () => {
    renderPalette();
    await userEvent.click(button('Choice'));
    await userEvent.click(button('Choice'));
    const [a, b] = workflowStore.getState().nodes.slice(-2);
    expect(a!.data.config!).not.toBe(b!.data.config!);
    expect(a!.data.config!.questions).not.toBe(b!.data.config!.questions);
  });

  it('filters by entry label and type id', async () => {
    renderPalette();
    const search = screen.getByRole('searchbox', { name: 'Search nodes' });
    const labels = () =>
      within(screen.getByRole('complementary', { name: 'Node palette' }))
        .getAllByRole('listitem')
        .map((li) => li.textContent?.replace(/^\S+\s/, ''));
    await userEvent.type(search, 'score');
    expect(labels()).toEqual(['Score']);
    await userEvent.clear(search);
    await userEvent.type(search, 'jev');
    expect(labels()).toEqual(['Choice', 'Score', 'Noul']);
  });

  it('gives two clicks different ids and positions', async () => {
    renderPalette();
    const llm = button('Prompt');
    await userEvent.click(llm);
    await userEvent.click(llm);
    const [a, b] = workflowStore.getState().nodes.slice(-2);
    expect(a!.id).not.toBe(b!.id);
    expect(a!.position).not.toEqual(b!.position);
  });

  it('adds a node on Enter', async () => {
    renderPalette();
    const before = workflowStore.getState().nodes.length;
    button('Prompt').focus();
    await userEvent.keyboard('{Enter}');
    expect(workflowStore.getState().nodes).toHaveLength(before + 1);
  });

  it('does not re-render when a node moves', () => {
    let renders = 0;
    const spy = { ...registry, list: () => (renders++, registry.list()) };
    renderPalette({ registry: spy });
    act(() => void workflowStore.getState().addNode('llm', { x: 0, y: 0 }));
    const id = workflowStore.getState().nodes[0]!.id;
    const before = renders;
    act(() =>
      workflowStore
        .getState()
        .onNodesChange([{ type: 'position', id, position: { x: 1, y: 1 }, dragging: true }]),
    );
    expect(renders).toBe(before);
  });
});

describe('Palette edge cases', () => {
  it('says so when nothing matches the filter', async () => {
    renderPalette();
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search nodes' }), 'zzzzzz');
    expect(screen.getByText('No matching nodes')).toBeInTheDocument();
  });

  it('adds nothing for an entry the editor cannot create', async () => {
    const [input] = registry.list();
    const stranger = { ...input!, def: { ...input!.def, type: 'stranger' } };
    renderPalette({ registry: createRegistry([stranger], registry.fallback) });
    const before = workflowStore.getState().nodes;
    await userEvent.click(screen.getAllByRole('button', { name: /./ })[1]!);
    expect(workflowStore.getState().nodes).toBe(before);
  });
});
