import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { workflowJsonSchema } from '@openjcockpit/workflow-designer-core';
import { prepareDiagramExport, prepareExport } from '../../persistence';
import ExportMenu from './ExportMenu';
import { useUiStore } from '../uiStore';
import { renderWithStore, workflowStore } from '../editorTestUtils';

const harness = {
  download: vi.fn(),
  copyText: vi.fn<(text: string) => Promise<void>>(),
};

beforeEach(() => {
  vi.useRealTimers();
  harness.download.mockReset();
  harness.copyText.mockReset().mockResolvedValue(undefined);
});

function Harness({ warningCount = 0 }: { warningCount?: number }) {
  return (
    <ExportMenu
      warningCount={warningCount}
      download={harness.download}
      copyText={harness.copyText}
    />
  );
}

const breakWorkflow = () => {
  const s = workflowStore.getState();
  act(() => s.removeNodes(s.nodes.filter((n) => n.type === 'output').map((n) => n.id)));
};

const openMenu = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: 'Export' }));

describe('ExportMenu', () => {
  it('Workflow row downloads exactly what prepareExport produces', async () => {
    const user = userEvent.setup();
    renderWithStore(<Harness />);
    const { download } = harness;
    await openMenu(user);
    await user.click(screen.getByRole('button', { name: 'Download Workflow (.json)' }));
    const expected = prepareExport(workflowStore);
    if (!expected.ok) throw new Error('fixture should export');
    expect(download).toHaveBeenCalledWith(expected.text, expected.filename);
  });

  it('Mermaid row downloads a .mermaid.mmd file', async () => {
    const user = userEvent.setup();
    renderWithStore(<Harness />);
    const { download } = harness;
    await openMenu(user);
    await user.click(screen.getByRole('button', { name: 'Download Mermaid diagram (.mmd)' }));
    const expected = prepareDiagramExport(workflowStore, 'mermaid');
    if (!expected.ok) throw new Error('fixture should export');
    expect(expected.filename.endsWith('.mermaid.mmd')).toBe(true);
    expect(download).toHaveBeenCalledWith(expected.text, expected.filename);
  });

  it('Graphviz DOT row downloads a .dot file', async () => {
    const user = userEvent.setup();
    renderWithStore(<Harness />);
    const { download } = harness;
    await openMenu(user);
    await user.click(screen.getByRole('button', { name: 'Download Graphviz DOT (.dot)' }));
    const expected = prepareDiagramExport(workflowStore, 'dot');
    if (!expected.ok) throw new Error('fixture should export');
    expect(expected.filename.endsWith('.dot')).toBe(true);
    expect(download).toHaveBeenCalledWith(expected.text, expected.filename);
  });

  it('JSON Schema row downloads workflow.schema.json', async () => {
    const user = userEvent.setup();
    renderWithStore(<Harness />);
    const { download } = harness;
    await openMenu(user);
    await user.click(screen.getByRole('button', { name: 'Download JSON Schema (.json)' }));
    expect(download).toHaveBeenCalledWith(
      JSON.stringify(workflowJsonSchema(), null, 2) + '\n',
      'workflow.schema.json',
    );
  });

  it("each row's Copy button copies its own text and shows a row-specific status", async () => {
    const user = userEvent.setup();
    renderWithStore(<Harness />);
    const { copyText } = harness;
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
  });

  it('Mermaid and DOT rows still export a workflow that has validation errors', async () => {
    const user = userEvent.setup();
    renderWithStore(<Harness />);
    const { download } = harness;
    breakWorkflow();
    await openMenu(user);
    await user.click(screen.getByRole('button', { name: 'Download Mermaid diagram (.mmd)' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(download).toHaveBeenCalledTimes(1);

    await openMenu(user);
    await user.click(screen.getByRole('button', { name: 'Download Graphviz DOT (.dot)' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(download).toHaveBeenCalledTimes(2);
  });

  it('the Workflow row is blocked on errors, and Export anyway downloads it', async () => {
    const user = userEvent.setup();
    renderWithStore(<Harness />);
    const { download } = harness;
    breakWorkflow();
    await openMenu(user);
    await user.click(screen.getByRole('button', { name: 'Download Workflow (.json)' }));
    expect(screen.getByRole('dialog')).toHaveTextContent(/errors?\. A workflow with errors/);
    expect(download).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Export anyway' }));
    expect(download).toHaveBeenCalledTimes(1);
  });

  it('Show problems opens the problems panel and closes the dialog', async () => {
    const user = userEvent.setup();
    renderWithStore(<Harness />);
    breakWorkflow();
    await openMenu(user);
    await user.click(screen.getByRole('button', { name: 'Download Workflow (.json)' }));
    await user.click(screen.getByRole('button', { name: 'Show problems' }));
    expect(useUiStore.getState().problemsOpen).toBe(true);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('an unrepresentable state blocks Workflow, Mermaid and DOT, but not JSON Schema', async () => {
    const user = userEvent.setup();
    renderWithStore(<Harness />);
    const { download } = harness;
    act(() => workflowStore.getState().updateMeta({ name: '' }));

    // The menu opens once and stays open across a blocked attempt — closing the "Can't export"
    // dialog only clears the dialog, not the menu.
    await openMenu(user);
    await user.click(screen.getByRole('button', { name: 'Download Workflow (.json)' }));
    expect(screen.getByRole('dialog')).toHaveTextContent("Can't export");
    expect(screen.queryByRole('button', { name: 'Export anyway' })).not.toBeInTheDocument();
    // Two "Close" buttons: the dialog's own × dismiss and its action button.
    await user.click(screen.getAllByRole('button', { name: 'Close' })[1]!);

    await user.click(screen.getByRole('button', { name: 'Download Mermaid diagram (.mmd)' }));
    expect(screen.getByRole('dialog')).toHaveTextContent("Can't export");
    await user.click(screen.getAllByRole('button', { name: 'Close' })[1]!);

    await user.click(screen.getByRole('button', { name: 'Download Graphviz DOT (.dot)' }));
    expect(screen.getByRole('dialog')).toHaveTextContent("Can't export");
    await user.click(screen.getAllByRole('button', { name: 'Close' })[1]!);

    await user.click(screen.getByRole('button', { name: 'Download JSON Schema (.json)' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(download).toHaveBeenCalledWith(expect.any(String), 'workflow.schema.json');
  });

  it('shows an alert suggesting Download when the clipboard fails', async () => {
    const user = userEvent.setup();
    renderWithStore(<Harness />);
    const { copyText } = harness;
    copyText.mockRejectedValue(new Error('denied'));
    await openMenu(user);
    await user.click(screen.getByRole('button', { name: 'Copy Workflow (.json)' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Couldn't copy: denied. Use Download instead.",
    );
  });

  it('clears the success message after two seconds', async () => {
    vi.useFakeTimers();
    renderWithStore(<Harness />);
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
  });

  it('carries the warning-count hint on the Workflow row only', async () => {
    const user = userEvent.setup();
    renderWithStore(<Harness warningCount={3} />);
    await openMenu(user);
    expect(screen.getByRole('button', { name: 'Download Workflow (.json)' })).toHaveAttribute(
      'aria-describedby',
      'export-warnings',
    );
    expect(
      screen.getByRole('button', { name: 'Download Mermaid diagram (.mmd)' }),
    ).not.toHaveAttribute('aria-describedby');
    expect(screen.getByText('3 warnings')).toBeInTheDocument();
  });

  it('closes on Escape', async () => {
    const user = userEvent.setup();
    renderWithStore(<Harness />);
    await openMenu(user);
    expect(screen.getByRole('menu')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('ignores other keys and closes on a mousedown outside the menu, not inside it', async () => {
    const user = userEvent.setup();
    renderWithStore(<Harness />);
    await openMenu(user);
    await user.keyboard('a');
    expect(screen.getByRole('menu')).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('menu'));
    expect(screen.getByRole('menu')).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('reports a clipboard failure that is not an Error', async () => {
    const user = userEvent.setup();
    renderWithStore(<Harness />);
    harness.copyText.mockRejectedValue('nope');
    await openMenu(user);
    await user.click(screen.getByRole('button', { name: 'Copy Workflow (.json)' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't copy: nope");
  });

  it('copies through the clipboard API when no copy function is injected', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    renderWithStore(<ExportMenu warningCount={0} download={harness.download} />);
    fireEvent.click(screen.getByRole('button', { name: 'Export' }));
    fireEvent.click(screen.getByRole('button', { name: 'Copy JSON Schema (.json)' }));
    expect(await screen.findByText('Copied JSON Schema')).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('"$schema"'));
  });
});
