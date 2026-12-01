import { act, createEvent, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import Toolbar from './Toolbar';
import { useUiStore } from '../uiStore';
import {
  fixtureDefinition,
  renderWithStore,
  serializeWorkflow,
  workflowStore,
} from '../editorTestUtils';

beforeEach(() => vi.useRealTimers());

describe('Toolbar', () => {
  it('typing a name updates the store', async () => {
    const user = userEvent.setup();
    renderWithStore(<Toolbar />);
    const input = screen.getByRole('textbox', { name: 'Workflow name' });
    await user.clear(input);
    await user.type(input, 'X');
    expect(workflowStore.getState().name).toBe('X');
  });

  it('renders the export menu, wired to the open workflow', async () => {
    // Full coverage of the menu's rows and gating lives in ExportMenu.test.tsx; this just proves
    // Toolbar wires the workflow store into it.
    const user = userEvent.setup();
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:x', revokeObjectURL: vi.fn() });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    renderWithStore(<Toolbar />);
    await user.click(screen.getByRole('button', { name: 'Export' }));
    await user.click(screen.getByRole('button', { name: 'Download Workflow (.json)' }));
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe(
      'support-ticket-triage.workflow.json',
    );
    click.mockRestore();
    vi.unstubAllGlobals();
  });

  it('imports a valid file and opens it', async () => {
    const user = userEvent.setup();
    renderWithStore(<Toolbar />);
    const file = new File(
      [serializeWorkflow({ ...fixtureDefinition(), id: 'imp', name: 'Imported' })],
      'a.json',
      {
        type: 'application/json',
      },
    );
    await user.upload(screen.getByLabelText('Import workflow file'), file);
    await waitFor(() => expect(workflowStore.getState().id).toBe('imp'));
  });

  it('asks before an import replaces unsaved edits', async () => {
    const user = userEvent.setup();
    renderWithStore(<Toolbar />);
    act(() => workflowStore.getState().updateMeta({ name: 'Unsaved' }));
    const incoming = serializeWorkflow({ ...fixtureDefinition(), id: 'imp', name: 'Imported' });
    await user.upload(
      screen.getByLabelText('Import workflow file'),
      new File([incoming], 'a.json'),
    );
    expect(
      await screen.findByRole('dialog', { name: 'Replace the open workflow?' }),
    ).toBeInTheDocument();
    expect(workflowStore.getState().id).not.toBe('imp');

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(workflowStore.getState().name).toBe('Unsaved');

    await user.upload(
      screen.getByLabelText('Import workflow file'),
      new File([incoming], 'a.json'),
    );
    await user.click(await screen.findByRole('button', { name: 'Replace' }));
    await waitFor(() => expect(workflowStore.getState().id).toBe('imp'));
  });

  it('shows paths for an invalid file and leaves the workflow alone', async () => {
    const user = userEvent.setup();
    renderWithStore(<Toolbar />);
    const before = workflowStore.getState().id;
    const file = new File([JSON.stringify({ schemaVersion: 1 })], 'bad.json', {
      type: 'application/json',
    });
    await user.upload(screen.getByLabelText('Import workflow file'), file);
    expect(await screen.findByRole('dialog')).toHaveTextContent(/name/);
    expect(workflowStore.getState().id).toBe(before);
  });

  it('lays out a file without positions, with no undo step and no notice', async () => {
    const user = userEvent.setup();
    renderWithStore(<Toolbar />);
    const def: Record<string, unknown> = { ...fixtureDefinition(), id: 'nolayout' };
    delete def.ui;
    await user.upload(
      screen.getByLabelText('Import workflow file'),
      new File([JSON.stringify(def)], 'n.json'),
    );
    await waitFor(() => {
      const xs = new Set(workflowStore.getState().nodes.map((n) => n.position.x));
      expect(xs.size).toBeGreaterThan(1);
    });
    await waitFor(() => expect(workflowStore.getState().canUndo).toBe(false));
    expect(workflowStore.getState().dirty).toBe(false);
    expect(screen.queryByText(/no layout/)).toBeNull();
  });

  it('disables Auto layout without nodes and runs it on click', async () => {
    const user = userEvent.setup();
    renderWithStore(<Toolbar />);
    const button = screen.getByRole('button', { name: 'Auto layout' });
    expect(button).toBeEnabled();
    act(() =>
      workflowStore.getState().removeNodes(workflowStore.getState().nodes.map((n) => n.id)),
    );
    expect(button).toBeDisabled();
    await act(async () => workflowStore.getState().undo());
    expect(button).toBeEnabled();
    await user.click(button);
    await waitFor(() => expect(workflowStore.getState().canUndo).toBe(true));
  });

  it('opens the shortcut cheat sheet from the ? button', async () => {
    const user = userEvent.setup();
    renderWithStore(<Toolbar />);
    await user.click(screen.getByRole('button', { name: 'Keyboard shortcuts' }));
    expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeInTheDocument();
  });

  it('undo and redo buttons follow the history', async () => {
    const user = userEvent.setup();
    renderWithStore(<Toolbar />);
    const undo = screen.getByRole('button', { name: 'Undo' });
    const redo = screen.getByRole('button', { name: 'Redo' });
    expect(undo).toBeDisabled();
    expect(redo).toBeDisabled();
    const name = workflowStore.getState().name;
    act(() => workflowStore.getState().updateMeta({ name: 'Edited' }));
    expect(undo).toBeEnabled();
    await user.click(undo);
    expect(workflowStore.getState().name).toBe(name);
    expect(redo).toBeEnabled();
  });
});

describe('Toolbar buttons', () => {
  it('keeps focus on the canvas when its buttons are pressed', async () => {
    renderWithStore(<Toolbar />);
    // Disabled buttons never see the event, so enable every one of them first.
    // Each change is its own history step only when it runs in its own microtask.
    const step = (fn: () => void) =>
      act(async () => {
        fn();
        await Promise.resolve();
      });
    let groupId = '';
    await step(() => {
      groupId = workflowStore.getState().groupNodes(['jev1', 'llm1'])!;
    });
    await step(() => void workflowStore.getState().addNote({ x: 0, y: 0 }));
    await step(() => workflowStore.getState().undo());
    await step(() => workflowStore.getState().selectNodes([groupId, 'input1', 'out_low']));
    for (const name of ['Undo', 'Redo', 'Group', 'Ungroup']) {
      expect(screen.getByRole('button', { name: new RegExp(`^${name}`) })).toBeEnabled();
    }
    for (const name of ['Undo', 'Redo', 'Auto layout', 'Add note', 'Group', 'Ungroup']) {
      const button = screen.getByRole('button', { name: new RegExp(`^${name}`) });
      const event = createEvent.mouseDown(button);
      fireEvent(button, event);
      expect(event.defaultPrevented).toBe(true);
    }
  });

  it('opens the node search from the jump button', async () => {
    const user = userEvent.setup();
    renderWithStore(<Toolbar />);
    await user.click(screen.getByRole('button', { name: /^Jump to node/ }));
    expect(useUiStore.getState().searchOpen).toBe(true);
  });

  it('shows a layout failure as an alert', () => {
    renderWithStore(<Toolbar />);
    act(() => useUiStore.getState().setLayoutError('Layout failed'));
    expect(screen.getByRole('alert')).toHaveTextContent('Layout failed');
    act(() => useUiStore.getState().setLayoutError(undefined));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('opens the file picker from the Import button, and ignores a cancelled pick', async () => {
    const user = userEvent.setup();
    renderWithStore(<Toolbar />);
    const input = screen.getByLabelText('Import workflow file');
    const click = vi.spyOn(input, 'click').mockImplementation(() => undefined);
    await user.click(screen.getByRole('button', { name: 'Import…' }));
    expect(click).toHaveBeenCalled();
    const before = workflowStore.getState().id;
    fireEvent.change(input, { target: { files: [] } });
    expect(workflowStore.getState().id).toBe(before);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
