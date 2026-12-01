import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { workflowStore } from '../../store';
import { renderWithPersistence, fixtureDefinition, serializeWorkflow } from '../persistence/persistenceTestUtils';
import Toolbar from './Toolbar';

beforeEach(() => vi.useRealTimers());

describe('Toolbar', () => {
  it('typing a name updates the store', async () => {
    const user = userEvent.setup();
    renderWithPersistence(<Toolbar />);
    const input = screen.getByRole('textbox', { name: 'Workflow name' });
    await user.clear(input);
    await user.type(input, 'X');
    expect(workflowStore.getState().name).toBe('X');
  });

  it('shows the save status and an alert when nothing can be saved', async () => {
    const user = userEvent.setup();
    const { autosave } = renderWithPersistence(<Toolbar />);
    expect(screen.getByText(/^Saved/)).toBeInTheDocument();
    await user.clear(screen.getByRole('textbox', { name: 'Workflow name' }));
    expect(screen.getByText('Saving…')).toBeInTheDocument();
    act(() => void autosave.flush());
    expect(screen.getByRole('alert')).toHaveTextContent(/^Not saved:/);
    autosave.stop();
  });

  it('renders the export menu, wired to a working workflow', async () => {
    // Full coverage of the menu's rows and gating lives in ExportMenu.test.tsx; this just proves
    // Toolbar wires the real persistence context and workflow store into it.
    const user = userEvent.setup();
    const { download, autosave } = renderWithPersistence(<Toolbar />);
    await user.click(screen.getByRole('button', { name: 'Export' }));
    await user.click(screen.getByRole('button', { name: 'Download Workflow (.json)' }));
    expect(download).toHaveBeenCalledWith(expect.any(String), 'support-ticket-triage.workflow.json');
    autosave.stop();
  });

  it('imports a valid file and opens it', async () => {
    const user = userEvent.setup();
    const { autosave } = renderWithPersistence(<Toolbar />);
    const file = new File([serializeWorkflow({ ...fixtureDefinition(), id: 'imp', name: 'Imported' })], 'a.json', {
      type: 'application/json',
    });
    await user.upload(screen.getByLabelText('Import workflow file'), file);
    await waitFor(() => expect(workflowStore.getState().id).toBe('imp'));
    autosave.stop();
  });

  it('shows paths for an invalid file and leaves the workflow alone', async () => {
    const user = userEvent.setup();
    const { autosave } = renderWithPersistence(<Toolbar />);
    const before = workflowStore.getState().id;
    const file = new File([JSON.stringify({ schemaVersion: 1 })], 'bad.json', { type: 'application/json' });
    await user.upload(screen.getByLabelText('Import workflow file'), file);
    expect(await screen.findByRole('dialog')).toHaveTextContent(/name/);
    expect(workflowStore.getState().id).toBe(before);
    autosave.stop();
  });

  it('lays out a file without positions, with no undo step and no notice', async () => {
    const user = userEvent.setup();
    const { autosave } = renderWithPersistence(<Toolbar />);
    const def: Record<string, unknown> = { ...fixtureDefinition(), id: 'nolayout' };
    delete def.ui;
    await user.upload(screen.getByLabelText('Import workflow file'), new File([JSON.stringify(def)], 'n.json'));
    await waitFor(() => {
      const xs = new Set(workflowStore.getState().nodes.map((n) => n.position.x));
      expect(xs.size).toBeGreaterThan(1);
    });
    await waitFor(() => expect(workflowStore.getState().canUndo).toBe(false));
    expect(workflowStore.getState().dirty).toBe(false);
    expect(screen.queryByText(/no layout/)).toBeNull();
    autosave.stop();
  });

  it('disables Auto layout without nodes and runs it on click', async () => {
    const user = userEvent.setup();
    const { autosave } = renderWithPersistence(<Toolbar />);
    const button = screen.getByRole('button', { name: 'Auto layout' });
    expect(button).toBeEnabled();
    act(() => workflowStore.getState().removeNodes(workflowStore.getState().nodes.map((n) => n.id)));
    expect(button).toBeDisabled();
    act(() => workflowStore.getState().undo());
    expect(button).toBeEnabled();
    await user.click(button);
    await waitFor(() => expect(workflowStore.getState().canUndo).toBe(true));
    autosave.stop();
  });

  it('opens the shortcut cheat sheet from the ? button', async () => {
    const user = userEvent.setup();
    const { autosave } = renderWithPersistence(<Toolbar />);
    await user.click(screen.getByRole('button', { name: 'Keyboard shortcuts' }));
    expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeInTheDocument();
    autosave.stop();
  });

  it('undo and redo buttons follow the history', async () => {
    const user = userEvent.setup();
    const { autosave } = renderWithPersistence(<Toolbar />);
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
    autosave.stop();
  });
});
