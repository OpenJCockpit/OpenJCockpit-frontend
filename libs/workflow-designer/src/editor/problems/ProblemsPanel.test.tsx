import { act, createEvent, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReactFlowProvider } from '@xyflow/react';

import { fixtureDefinition } from '@openjcockpit/workflow-designer-core/testing';
const triage = fixtureDefinition();
import { fromDefinition, WorkflowSchema } from '@openjcockpit/workflow-designer-core';
import { selectIssueCounts, selectSelectedNodeId } from '../../store';
import { loadFixture } from '../inspector/inspectorTestUtils';
import ProblemsPanel from './ProblemsPanel';
import { useUiStore } from '../uiStore';
import { renderWithStore, workflowStore } from '../editorTestUtils';

const fitView = vi.fn();
vi.mock('@xyflow/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@xyflow/react')>();
  return { ...actual, useReactFlow: () => ({ ...actual.useReactFlow(), fitView }) };
});

const stubMotion = (reduce: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: reduce }));

beforeEach(() => {
  fitView.mockClear();
  stubMotion(false);
  loadFixture();
  act(() => useUiStore.getState().setProblemsOpen(false));
});
afterEach(() => vi.unstubAllGlobals());

const state = () => workflowStore.getState();
const renderPanel = (openPanel = true) => {
  act(() => useUiStore.getState().setProblemsOpen(openPanel));
  return renderWithStore(
    <ReactFlowProvider>
      <ProblemsPanel />
    </ReactFlowProvider>,
  );
};
const breakNode = () => act(() => state().updateNodeConfig('llm1', { provider: 5 }));
/** A document whose first jev edge points at a port that doesn't exist. */
const loadBadEdge = () =>
  act(() => {
    const def = WorkflowSchema.parse(structuredClone(triage));
    def.edges[1]!.source.port = 'nope';
    state().loadWorkflow(fromDefinition(def));
  });
const count = (level: 'error' | 'warning') =>
  state().issues.filter((i) => i.level === level).length;
const rows = () => screen.queryAllByRole('listitem');
const rowLevel = (row: HTMLElement) =>
  within(row)
    .getByLabelText(/^(Error|Warning)$/)
    .getAttribute('aria-label');

describe('ProblemsPanel', () => {
  it('is collapsed by default with the counts hidden; the toggle opens it and shows them', async () => {
    breakNode();
    renderPanel(false);
    const toggle = screen.getByRole('button', { name: /^Problems/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: /^Errors/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Warnings/ })).not.toBeInTheDocument();
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: `Errors ${count('error')}` })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: `Warnings ${count('warning')}` }),
    ).toBeInTheDocument();
    expect(rows()).toHaveLength(state().issues.length);
  });

  it('lists errors before warnings', () => {
    act(() => state().removeEdges(['e1']));
    breakNode();
    renderPanel();
    expect(count('warning')).toBeGreaterThan(0);
    const levels = rows().map(rowLevel);
    expect(levels).toContain('Warning');
    expect(levels.indexOf('Warning')).toBeGreaterThan(levels.lastIndexOf('Error'));
  });

  it('filters by level without changing counts, and does not call a filtered list clean', async () => {
    act(() => state().removeEdges(['e1']));
    breakNode();
    renderPanel();
    const warnings = count('warning');
    const chip = screen.getByRole('button', { name: `Warnings ${warnings}` });
    await userEvent.click(chip);
    expect(chip).toHaveAttribute('aria-pressed', 'false');
    expect(chip).toHaveTextContent(`Warnings ${warnings}`);
    expect(rows().map(rowLevel)).not.toContain('Warning');
    await userEvent.click(screen.getByRole('button', { name: `Errors ${count('error')}` }));
    expect(screen.getByText('No problems match the filter.')).toBeInTheDocument();
    expect(screen.queryByText('No problems.')).not.toBeInTheDocument();
  });

  it('shows "No problems." for a clean workflow', () => {
    expect(state().issues).toEqual([]);
    renderPanel();
    expect(screen.getByText('No problems.')).toBeInTheDocument();
  });

  it('selects the node for a node issue and animates the view', async () => {
    breakNode();
    renderPanel();
    await userEvent.click(within(rows()[0]!).getByRole('button'));
    expect(selectSelectedNodeId(state())).toBe('llm1');
    expect(fitView).toHaveBeenCalledWith(
      expect.objectContaining({ nodes: [{ id: 'llm1' }], duration: 300 }),
    );
  });

  it('uses no animation under reduced motion', async () => {
    stubMotion(true);
    breakNode();
    renderPanel();
    await userEvent.click(within(rows()[0]!).getByRole('button'));
    expect(fitView).toHaveBeenCalledWith(expect.objectContaining({ duration: 0 }));
  });

  it('selects the edge (and no node) for an edge issue', async () => {
    loadBadEdge();
    renderPanel();
    const button = document.querySelector('[data-code="edge.port-missing"]') as HTMLElement;
    await userEvent.click(button);
    expect(
      state()
        .edges.filter((e) => e.selected)
        .map((e) => e.id),
    ).toEqual(['e2']);
    expect(state().nodes.some((n) => n.selected)).toBe(false);
    expect(fitView).toHaveBeenCalledWith(
      expect.objectContaining({ nodes: [{ id: 'jev1' }, { id: 'llm1' }] }),
    );
  });

  it('leaves workflow-level issues inert but readable', async () => {
    act(() => state().updateSettings({ maxIterations: undefined }));
    act(() => state().loadWorkflow({ ...state(), nodes: [], edges: [] }));
    renderPanel();
    const button = within(rows()[0]!).getByRole('button');
    expect(button).toHaveAttribute('aria-disabled', 'true');
    const before = state().nodes;
    await userEvent.click(button);
    expect(state().nodes).toBe(before);
    expect(fitView).not.toHaveBeenCalled();
  });

  it('drops the row when the config is fixed', () => {
    const good = state().nodes.find((n) => n.id === 'llm1')!.data.config!;
    breakNode();
    renderPanel();
    expect(rows().length).toBeGreaterThan(0);
    act(() => state().updateNodeConfig('llm1', good));
    expect(screen.getByText('No problems.')).toBeInTheDocument();
  });
});

describe('collapsed badges', () => {
  it('shows error and warning counts and includes them in the accessible name', () => {
    breakNode();
    renderPanel(false);
    const { errors, warnings } = selectIssueCounts(state());
    expect(errors).toBeGreaterThan(0);
    const button = screen.getByRole('button', { name: /^Problems/ });
    expect(button).toHaveAccessibleName(new RegExp(`${errors} error${errors === 1 ? '' : 's'}`));
    expect(button.querySelector('[data-level="error"]')).toHaveTextContent(String(errors));
    expect(!!button.querySelector('[data-level="warning"]')).toBe(warnings > 0);
  });

  it('shows no badge for zero issues and updates as issues change', () => {
    renderPanel(false);
    const button = screen.getByRole('button', { name: 'Problems' });
    expect(button.querySelector('[aria-hidden][data-level]')).toBeNull();
    breakNode();
    expect(
      screen.getByRole('button', { name: /^Problems/ }).querySelector('[data-level="error"]'),
    ).not.toBeNull();
  });

  it('hides badges while open', () => {
    breakNode();
    renderPanel(true);
    expect(document.querySelector('[aria-hidden][data-level]')).toBeNull();
  });
});

describe('resizing', () => {
  const splitter = () => screen.getByRole('separator', { name: 'Resize problems panel' });
  const pointer = (type: 'pointerDown' | 'pointerMove', clientY = 0) => {
    const event = createEvent[type](splitter(), { clientY });
    fireEvent(splitter(), event);
    return event;
  };

  beforeEach(() => {
    Object.assign(HTMLElement.prototype, { setPointerCapture: vi.fn() });
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
      bottom: 600,
      height: 40,
    } as DOMRect);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    Reflect.deleteProperty(HTMLElement.prototype, 'setPointerCapture');
  });

  it('is only offered while the panel is open', () => {
    renderPanel(false);
    expect(screen.queryByRole('separator')).toBeNull();
  });

  it('follows the pointer while dragging, within limits, and stops on release or cancel', () => {
    renderPanel();
    expect(splitter()).toHaveAttribute('aria-valuenow', '200');
    pointer('pointerMove', 300);
    expect(splitter()).toHaveAttribute('aria-valuenow', '200');
    expect(pointer('pointerDown').defaultPrevented).toBe(true);
    expect(splitter()).toHaveAttribute('data-dragging', 'true');
    pointer('pointerMove', 400);
    expect(splitter()).toHaveAttribute('aria-valuenow', '160');
    pointer('pointerMove', 590);
    expect(splitter()).toHaveAttribute('aria-valuenow', '80');
    pointer('pointerMove', -1000);
    expect(splitter()).toHaveAttribute(
      'aria-valuenow',
      String(Math.round(window.innerHeight * 0.7)),
    );
    fireEvent.pointerUp(splitter());
    expect(splitter()).not.toHaveAttribute('data-dragging');
    pointer('pointerMove', 400);
    expect(splitter()).toHaveAttribute(
      'aria-valuenow',
      String(Math.round(window.innerHeight * 0.7)),
    );
    pointer('pointerDown');
    fireEvent.pointerCancel(splitter());
    expect(splitter()).not.toHaveAttribute('data-dragging');
  });

  it('resizes with the arrow keys and ignores other keys', async () => {
    renderPanel();
    splitter().focus();
    await userEvent.keyboard('{ArrowUp}');
    expect(splitter()).toHaveAttribute('aria-valuenow', '216');
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    expect(splitter()).toHaveAttribute('aria-valuenow', '184');
    await userEvent.keyboard('a');
    expect(splitter()).toHaveAttribute('aria-valuenow', '184');
  });
});

describe('filtering by text', () => {
  const search = () => screen.getByRole('searchbox', { name: 'Filter problems' });

  beforeEach(() => {
    act(() => state().removeEdges(['e1']));
    breakNode();
  });

  it('matches the target, message, path or code, and says when nothing does', async () => {
    renderPanel();
    const total = rows().length;
    await userEvent.type(search(), 'llm1');
    expect(rows().length).toBeGreaterThan(0);
    expect(rows().length).toBeLessThan(total);
    await userEvent.clear(search());
    await userEvent.type(search(), 'provider');
    expect(rows().length).toBeGreaterThan(0);
    await userEvent.clear(search());
    await userEvent.type(search(), 'zzzzzz');
    expect(screen.getByText('No problems match the filter.')).toBeInTheDocument();
  });

  it('clears on Escape without closing the panel, and lets Escape through when empty', async () => {
    renderPanel();
    await userEvent.type(search(), 'zzzzzz');
    await userEvent.keyboard('{Escape}');
    expect(search()).toHaveValue('');
    expect(rows()).toHaveLength(state().issues.length);
    await userEvent.keyboard('{Escape}');
    expect(search()).toBeInTheDocument();
  });
});

describe('keyboard navigation of the list', () => {
  const buttons = () => rows().map((r) => within(r).getByRole('button'));

  beforeEach(() => {
    act(() => state().removeEdges(['e1']));
    breakNode();
  });

  it('moves focus between rows with the arrow keys, Home and End, stopping at the ends', async () => {
    renderPanel();
    const all = buttons();
    expect(all.length).toBeGreaterThan(2);
    all[0]!.focus();
    await userEvent.keyboard('{ArrowUp}');
    expect(all[0]).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    expect(all[1]).toHaveFocus();
    await userEvent.keyboard('{End}');
    expect(all[all.length - 1]).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    expect(all[all.length - 1]).toHaveFocus();
    await userEvent.keyboard('{Home}');
    expect(all[0]).toHaveFocus();
    await userEvent.keyboard('x');
    expect(all[0]).toHaveFocus();
  });

  it('closes on Escape', async () => {
    renderPanel();
    buttons()[0]!.focus();
    await userEvent.keyboard('{Escape}');
    expect(useUiStore.getState().problemsOpen).toBe(false);
  });

  it('starts from the list itself, and ignores keys from elsewhere inside it', () => {
    renderPanel();
    const body = document.getElementById('problems-list')!;
    const first = buttons()[0]!;
    fireEvent.keyDown(body, { key: 'ArrowDown' });
    expect(first).toHaveFocus();
    (document.activeElement as HTMLElement).blur();
    const text = first.querySelector('span')!;
    const event = createEvent.keyDown(text, { key: 'ArrowDown' });
    fireEvent(text, event);
    expect(event.defaultPrevented).toBe(false);
  });

  it('does nothing without rows', () => {
    loadFixture();
    renderPanel();
    const event = createEvent.keyDown(document.getElementById('problems-list')!, {
      key: 'ArrowDown',
    });
    fireEvent(document.getElementById('problems-list')!, event);
    expect(event.defaultPrevented).toBe(false);
  });
});

describe('marking the selected problem', () => {
  it('marks the row of a selected node and of a selected edge', () => {
    loadBadEdge();
    act(() => state().updateNodeConfig('llm1', { provider: 5 }));
    renderPanel();
    const current = () => document.querySelectorAll('[aria-current]').length;
    expect(current()).toBe(0);
    act(() => state().selectNodes(['llm1']));
    expect(document.querySelector('[data-node-id="llm1"][aria-current]')).toBeInTheDocument();
    act(() => state().selectEdges(['e2']));
    expect(
      document.querySelector('[data-code="edge.port-missing"][aria-current]'),
    ).toBeInTheDocument();
    expect(document.querySelector('[data-node-id="llm1"][aria-current]')).toBeNull();
  });
});
