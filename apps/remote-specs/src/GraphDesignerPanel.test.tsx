import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import GraphDesignerPanel from './GraphDesignerPanel';

const h = vi.hoisted(() => ({
  created: 0,
  importOk: true,
  exportOk: true,
  getGraph: vi.fn(),
  putGraph: vi.fn(),
  FakeApiError: class extends Error {
    constructor(
      message: string,
      readonly status: number,
    ) {
      super(message);
    }
  },
}));
const { FakeApiError } = h;

vi.mock('@openjcockpit/api', () => ({
  ApiError: h.FakeApiError,
  queryKeys: { workflows: ['workflows'] },
  listWorkflows: () =>
    Promise.resolve([
      { id: 'w1', name: 'One' },
      { id: 'w2', name: 'Two' },
      { id: 'w3', name: 'Three' },
      { id: 'w4', name: 'Four' },
      { id: 'w5', name: 'Five' },
    ]),
  getWorkflowGraph: h.getGraph,
  putWorkflowGraph: h.putGraph,
}));
vi.mock('@openjcockpit/i18n', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@openjcockpit/workflow', () => ({
  useGraphCatalog: () => ({ agents: [{ ref: 'local:a', label: 'A' }], skills: [] }),
}));
vi.mock('@openjcockpit/workflow-designer', () => ({
  createWorkflowStore: () => ({ id: ++h.created }),
  importWorkflowText: () => ({ ok: h.importOk }),
  prepareExport: () => (h.exportOk ? { ok: true, text: '{"id":"x"}' } : { ok: false }),
  WithWorkflowDesignerTranslations: ({ children }: { children: ReactNode }) => children,
  WorkflowDesigner: (props: { store: { id: number }; catalog: { agents: unknown[] } }) => (
    <p>
      designer store {props.store.id} with {props.catalog.agents.length} agent
    </p>
  ),
}));

function renderPanel() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <GraphDesignerPanel />
    </QueryClientProvider>,
  );
}

async function pick(id: string) {
  await screen.findByRole('option', { name: 'One' });
  fireEvent.change(screen.getByRole('combobox'), { target: { value: id } });
}

describe('GraphDesignerPanel', () => {
  beforeEach(() => {
    h.importOk = true;
    h.exportOk = true;
    h.getGraph.mockReset().mockResolvedValue({ id: 'x' });
    h.putGraph.mockReset().mockResolvedValue({});
  });

  it('loads the stored graph of the chosen workflow and keeps its draft when reopened', async () => {
    const first = renderPanel();
    expect(screen.queryByRole('button', { name: 'graph.editor.save' })).not.toBeInTheDocument();
    await pick('w1');
    expect(await screen.findByText(/designer store \d+ with 1 agent/)).toBeInTheDocument();
    const text = screen.getByText(/designer store/).textContent;
    first.unmount();

    renderPanel();
    expect(await screen.findByText(text ?? '')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('combobox')).toHaveValue('w1'));
    expect(h.getGraph).toHaveBeenCalledTimes(1);

    fireEvent.change(screen.getByRole('combobox'), { target: { value: '' } });
    await waitFor(() => expect(screen.queryByText(/designer store/)).not.toBeInTheDocument());
  });

  it('saves the exported graph', async () => {
    renderPanel();
    await pick('w2');
    await screen.findByText(/designer store/);
    fireEvent.click(screen.getByRole('button', { name: 'graph.editor.save' }));
    expect(await screen.findByText('graph.editor.saved')).toBeInTheDocument();
    expect(h.putGraph).toHaveBeenCalledWith('w2', { id: 'x' });
  });

  it('refuses to save a graph with errors', async () => {
    renderPanel();
    await pick('w1');
    await screen.findByText(/designer store/);
    h.exportOk = false;
    fireEvent.click(screen.getByRole('button', { name: 'graph.editor.save' }));
    expect(await screen.findByText('graph.editor.fixErrors')).toBeInTheDocument();
    expect(h.putGraph).not.toHaveBeenCalled();
  });

  it('shows the server message when the save is rejected, and a fallback otherwise', async () => {
    renderPanel();
    await pick('w1');
    await screen.findByText(/designer store/);
    h.putGraph.mockRejectedValueOnce(new Error('unknown agent'));
    fireEvent.click(screen.getByRole('button', { name: 'graph.editor.save' }));
    expect(await screen.findByText('unknown agent')).toBeInTheDocument();
    h.putGraph.mockRejectedValueOnce('boom');
    fireEvent.click(screen.getByRole('button', { name: 'graph.editor.save' }));
    expect(await screen.findByText('graph.editor.saveFailed')).toBeInTheDocument();
  });

  it('explains a workflow without a graph, a failed load and an unreadable graph', async () => {
    renderPanel();
    h.getGraph.mockRejectedValueOnce(new FakeApiError('nope', 404));
    await pick('w3');
    expect(await screen.findByText('graph.editor.noGraph')).toBeInTheDocument();
    h.getGraph.mockRejectedValueOnce(new Error('down'));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'w4' } });
    expect(await screen.findByText('graph.editor.loadFailed')).toBeInTheDocument();
    h.importOk = false;
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'w5' } });
    expect(await screen.findByText('graph.editor.invalid')).toBeInTheDocument();
  });
});
