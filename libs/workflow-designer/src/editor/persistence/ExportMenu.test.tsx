import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { workflowJsonSchema } from '@openjcockpit/workflow-designer-core';
import { prepareDiagramExport, prepareExport } from '../../persistence';
import { workflowStore } from '../../store';
import ExportMenu from './ExportMenu';
import { usePersistence } from '../shared/persistenceContext';
import { renderWithPersistence } from './persistenceTestUtils';
import { useUiStore } from '../uiStore';

beforeEach(() => vi.useRealTimers());

function Harness({ warningCount = 0 }: { warningCount?: number }) {
  const persistence = usePersistence();
  return persistence ? <ExportMenu persistence={persistence} warningCount={warningCount} /> : null;
}

const breakWorkflow = () => {
  const s = workflowStore.getState();
  act(() => s.removeNodes(s.nodes.filter((n) => n.type === 'output').map((n) => n.id)));
};

const openMenu = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Export' }));

describe('ExportMenu', () => {
  it('Workflow row downloads exactly what prepareExport produces', async () => {
    const user = userEvent.setup();
    const { download, autosave } = renderWithPersistence(<Harness />);
    await openMenu(user);
    await user.click(screen.getByRole('button', { name: 'Download Workflow (.json)' }));
    const expected = prepareExport(workflowStore);
    if (!expected.ok) throw new Error('fixture should export');
    expect(download).toHaveBeenCalledWith(expected.text, expected.filename);
    autosave.stop();
  });

  it('Mermaid row downloads a .mermaid.mmd file', async () => {
    const user = userEvent.setup();
    const { download, autosave } = renderWithPersistence(<Harness />);
    await openMenu(user);
    await user.click(screen.getByRole('button', { name: 'Download Mermaid diagram (.mmd)' }));
    const expected = prepareDiagramExport(workflowStore, 'mermaid');
    if (!expected.ok) throw new Error('fixture should export');
    expect(expected.filename.endsWith('.mermaid.mmd')).toBe(true);
    expect(download).toHaveBeenCalledWith(expected.text, expected.filename);
    autosave.stop();
  });

  it('Graphviz DOT row downloads a .dot file', async () => {
    const user = userEvent.setup();
    const { download, autosave } = renderWithPersistence(<Harness />);
    await openMenu(user);
    await user.click(screen.getByRole('button', { name: 'Download Graphviz DOT (.dot)' }));
    const expected = prepareDiagramExport(workflowStore, 'dot');
    if (!expected.ok) throw new Error('fixture should export');
    expect(expected.filename.endsWith('.dot')).toBe(true);
    expect(download).toHaveBeenCalledWith(expected.text, expected.filename);
    autosave.stop();
  });

  it('JSON Schema row downloads workflow.schema.json', async () => {
    const user = userEvent.setup();
    const { download, autosave } = renderWithPersistence(<Harness />);
    await openMenu(user);
    await user.click(screen.getByRole('button', { name: 'Download JSON Schema (.json)' }));
    expect(download).toHaveBeenCalledWith(JSON.stringify(workflowJsonSchema(), null, 2) + '\n', 'workflow.schema.json');
    autosave.stop();
  });

  it("each row's Copy button copies its own text and shows a row-specific status", async () => {
    const user = userEvent.setup();
    const { copyText, autosave } = renderWithPersistence(<Harness />);
    await openMenu(user);

    await user.click(screen.getByRole('button', { name: 'Copy Workflow (.json)' }));
    expect(screen.getByText('Copied JSON')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Copy Mermaid diagram (.mmd)' }));
    expect(screen.getByText('Copied Mermaid')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Copy Graphviz DOT (.dot)' }));
    expect(screen.getByText('Copied DOT')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Copy JSON Schema (.json)' }));
    expect(screen.getByText('Copied JSON Schema')).toBeInTheDocument();

    const mermaidExpected = prepareDiagramExport(workflowStore, 'mermaid');
    if (mermaidExpected.ok) expect(copyText).toHaveBeenCalledWith(mermaidExpected.text);
    autosave.stop();
  });

  it('Mermaid and DOT rows still export a workflow that has validation errors', async () => {
    const user = userEvent.setup();
    const { download, autosave } = renderWithPersistence(<Harness />);
    breakWorkflow();
    await openMenu(user);
    await user.click(screen.getByRole('button', { name: 'Download Mermaid diagram (.mmd)' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(download).toHaveBeenCalledTimes(1);

    await openMenu(user);
    await user.click(screen.getByRole('button', { name: 'Download Graphviz DOT (.dot)' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(download).toHaveBeenCalledTimes(2);
    autosave.stop();
  });

  it('the Workflow row is blocked on errors, and Export anyway downloads it', async () => {
    const user = userEvent.setup();
    const { download, autosave } = renderWithPersistence(<Harness />);
    breakWorkflow();
    await openMenu(user);
    await user.click(screen.getByRole('button', { name: 'Download Workflow (.json)' }));
    expect(screen.getByRole('dialog')).toHaveTextContent(/errors?\. A workflow with errors/);
    expect(download).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Export anyway' }));
    expect(download).toHaveBeenCalledTimes(1);
    autosave.stop();
  });

  it('Show problems opens the problems panel and closes the dialog', async () => {
    const user = userEvent.setup();
    const { autosave } = renderWithPersistence(<Harness />);
    breakWorkflow();
    await openMenu(user);
    await user.click(screen.getByRole('button', { name: 'Download Workflow (.json)' }));
    await user.click(screen.getByRole('button', { name: 'Show problems' }));
    expect(useUiStore.getState().problemsOpen).toBe(true);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    autosave.stop();
  });

  it('an unrepresentable state blocks Workflow, Mermaid and DOT, but not JSON Schema', async () => {
    const user = userEvent.setup();
    const { download, autosave } = renderWithPersistence(<Harness />);
    act(() => workflowStore.getState().updateMeta({ name: '' }));

    // The menu opens once and stays open across a blocked attempt — closing the "Can't export"
    // dialog only clears the dialog, not the menu.
    await openMenu(user);
    await user.click(screen.getByRole('button', { name: 'Download Workflow (.json)' }));
    expect(screen.getByRole('dialog')).toHaveTextContent("Can't export");
    expect(screen.queryByRole('button', { name: 'Export anyway' })).not.toBeInTheDocument();
    // Two "Close" buttons: the dialog's own × dismiss and its action button.
    await user.click(screen.getAllByRole('button', { name: 'Close' })[1]);

    await user.click(screen.getByRole('button', { name: 'Download Mermaid diagram (.mmd)' }));
    expect(screen.getByRole('dialog')).toHaveTextContent("Can't export");
    await user.click(screen.getAllByRole('button', { name: 'Close' })[1]);

    await user.click(screen.getByRole('button', { name: 'Download Graphviz DOT (.dot)' }));
    expect(screen.getByRole('dialog')).toHaveTextContent("Can't export");
    await user.click(screen.getAllByRole('button', { name: 'Close' })[1]);

    await user.click(screen.getByRole('button', { name: 'Download JSON Schema (.json)' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(download).toHaveBeenCalledWith(expect.any(String), 'workflow.schema.json');
    autosave.stop();
  });

  it('shows an alert suggesting Download when the clipboard fails', async () => {
    const user = userEvent.setup();
    const { copyText, autosave } = renderWithPersistence(<Harness />);
    copyText.mockRejectedValue(new Error('denied'));
    await openMenu(user);
    await user.click(screen.getByRole('button', { name: 'Copy Workflow (.json)' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't copy: denied. Use Download instead.");
    autosave.stop();
  });

  it('clears the success message after two seconds', async () => {
    vi.useFakeTimers();
    const { autosave } = renderWithPersistence(<Harness />);
    // fireEvent, not userEvent: userEvent's internal delays hang under fake timers.
    fireEvent.click(screen.getByRole('button', { name: 'Export' }));
    fireEvent.click(screen.getByRole('button', { name: 'Copy Workflow (.json)' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByText('Copied JSON')).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(screen.queryByText('Copied JSON')).not.toBeInTheDocument();
    autosave.stop();
  });

  it('carries the warning-count hint on the Workflow row only', async () => {
    const user = userEvent.setup();
    renderWithPersistence(<Harness warningCount={3} />);
    await openMenu(user);
    expect(screen.getByRole('button', { name: 'Download Workflow (.json)' })).toHaveAttribute('aria-describedby', 'export-warnings');
    expect(screen.getByRole('button', { name: 'Download Mermaid diagram (.mmd)' })).not.toHaveAttribute('aria-describedby');
    expect(screen.getByText('3 warnings')).toBeInTheDocument();
  });

  it('closes on Escape', async () => {
    const user = userEvent.setup();
    const { autosave } = renderWithPersistence(<Harness />);
    await openMenu(user);
    expect(screen.getByRole('menu')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    autosave.stop();
  });
});
