import { act, screen, within } from '@testing-library/react';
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
