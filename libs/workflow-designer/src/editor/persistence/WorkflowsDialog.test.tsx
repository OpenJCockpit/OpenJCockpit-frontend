import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { serializeBackup } from '../../persistence';
import { workflowStore } from '../../store';
import { renderWithPersistence, fixtureDefinition } from './persistenceTestUtils';
import WorkflowsDialog from './WorkflowsDialog';

const seed = (backend: Parameters<NonNullable<Parameters<typeof renderWithPersistence>[2]>>[0], autosave: Parameters<NonNullable<Parameters<typeof renderWithPersistence>[2]>>[1]) => {
  autosave.flush({ force: true });
  backend.save({ ...fixtureDefinition(), id: 'other', name: 'Other flow' });
};

describe('WorkflowsDialog', () => {
  it('lists workflows with the current one marked, and opens another', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { autosave } = renderWithPersistence(<WorkflowsDialog onClose={onClose} />, undefined, seed);
    const rows = within(screen.getAllByRole('list')[0]).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(within(screen.getByText(/\(current\)/).closest('li')!).getByRole('button', { name: 'Duplicate' })).toBeInTheDocument();
    await user.click(within(rows.find((r) => r.textContent?.includes('Other flow'))!).getByRole('button', { name: 'Open' }));
    expect(workflowStore.getState().id).toBe('other');
    expect(onClose).toHaveBeenCalled();
    autosave.stop();
  });

  it('duplicates the current workflow', async () => {
    const user = userEvent.setup();
    const { autosave } = renderWithPersistence(<WorkflowsDialog onClose={() => {}} />, undefined, seed);
    await user.click(screen.getByRole('button', { name: 'Duplicate' }));
    expect(workflowStore.getState().name).toMatch(/ copy$/);
    autosave.stop();
  });

  it('deletes in two steps', async () => {
    const user = userEvent.setup();
    const { backend, autosave } = renderWithPersistence(<WorkflowsDialog onClose={() => {}} />, undefined, seed);
    const row = () => screen.getByText('Other flow').closest('li')!;
    await user.click(within(row()).getByRole('button', { name: 'Delete' }));
    await user.click(within(row()).getByRole('button', { name: 'No' }));
    expect(screen.getByText('Other flow')).toBeInTheDocument();

    await user.click(within(row()).getByRole('button', { name: 'Delete' }));
    await user.click(within(row()).getByRole('button', { name: 'Yes' }));
    expect(screen.queryByText('Other flow')).not.toBeInTheDocument();
    const list = backend.list();
    expect(list.ok && list.value.map((i) => i.id)).not.toContain('other');
    autosave.stop();
  });

  it('shows the error for a broken workflow with Download raw', async () => {
    const user = userEvent.setup();
    const { autosave, download } = renderWithPersistence(<WorkflowsDialog onClose={() => {}} />, undefined, (b, a, storage) => {
      seed(b, a);
      b.save({ ...fixtureDefinition(), id: 'bad', name: 'Broken flow' });
      storage.data.set('wfd:v1:wf:bad', '{broken');
    });
    const row = screen.getByText('Broken flow').closest('li')!;
    await user.click(within(row).getByRole('button', { name: 'Open' }));
    expect(screen.getByRole('alert')).toBeInTheDocument();
    await user.click(within(row).getByRole('button', { name: 'Download raw' }));
    expect(download).toHaveBeenCalledWith('{broken', 'bad.raw.json');
    autosave.stop();
  });

  it('starts a new workflow from an example, under a new id', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { backend, autosave } = renderWithPersistence(<WorkflowsDialog onClose={onClose} />, undefined, seed);
    const use = screen.getByRole('button', { name: 'Use example Summarize and translate' });
    await user.click(use);
    expect(workflowStore.getState().name).toBe('Summarize and translate');
    expect(workflowStore.getState().id).not.toBe('wf_ex_summarize');
    expect(onClose).toHaveBeenCalled();
    const list = backend.list();
    expect(list.ok && list.value.some((i) => i.name === 'Summarize and translate')).toBe(true);
    autosave.stop();
  });

  it('renames a closed row without switching to it; Escape discards, Enter commits', async () => {
    const user = userEvent.setup();
    const { backend, autosave } = renderWithPersistence(<WorkflowsDialog onClose={() => {}} />, undefined, seed);
    const row = screen.getByText('Other flow').closest('li')!;

    await user.click(within(row).getByRole('button', { name: 'Rename' }));
    const input = within(row).getByRole('textbox', { name: 'Rename Other flow' });
    expect(input).toHaveValue('Other flow');

    await user.clear(input);
    await user.type(input, 'Renamed flow');
    await user.keyboard('{Escape}');
    expect(within(row).getByText('Other flow')).toBeInTheDocument();
    const untouched = backend.load('other');
    expect(untouched.ok && untouched.value.name).toBe('Other flow');

    await user.click(within(row).getByRole('button', { name: 'Rename' }));
    const input2 = within(row).getByRole('textbox', { name: 'Rename Other flow' });
    await user.clear(input2);
    await user.type(input2, 'Renamed flow{Enter}');
    expect(within(row).getByText('Renamed flow')).toBeInTheDocument();
    const loaded = backend.load('other');
    expect(loaded.ok && loaded.value.name).toBe('Renamed flow');
    expect(workflowStore.getState().id).not.toBe('other');
    autosave.stop();
  });

  it('disables Save for an empty or whitespace-only name', async () => {
    const user = userEvent.setup();
    const { autosave } = renderWithPersistence(<WorkflowsDialog onClose={() => {}} />, undefined, seed);
    const row = screen.getByText('Other flow').closest('li')!;
    await user.click(within(row).getByRole('button', { name: 'Rename' }));
    const input = within(row).getByRole('textbox', { name: 'Rename Other flow' });
    await user.clear(input);
    expect(within(row).getByRole('button', { name: 'Save' })).toBeDisabled();
    await user.type(input, '   ');
    expect(within(row).getByRole('button', { name: 'Save' })).toBeDisabled();
    autosave.stop();
  });

  it('renaming the current row updates the shared store (what the toolbar reads)', async () => {
    const user = userEvent.setup();
    const { autosave } = renderWithPersistence(<WorkflowsDialog onClose={() => {}} />, undefined, seed);
    const row = screen.getByText(/\(current\)/).closest('li')!;
    await user.click(within(row).getByRole('button', { name: 'Rename' }));
    const input = within(row).getByRole('textbox');
    await user.clear(input);
    await user.type(input, 'Renamed current{Enter}');
    expect(workflowStore.getState().name).toBe('Renamed current');
    autosave.stop();
  });

  it('Export all downloads a backup file, reporting a skipped/unsaved summary', async () => {
    const user = userEvent.setup();
    const { autosave, download } = renderWithPersistence(<WorkflowsDialog onClose={() => {}} />, undefined, (b, a, storage) => {
      seed(b, a);
      b.save({ ...fixtureDefinition(), id: 'bad', name: 'Broken flow' });
      storage.data.set('wfd:v1:wf:bad', '{broken');
    });
    await user.click(screen.getByRole('button', { name: 'Export all' }));
    expect(download).toHaveBeenCalledTimes(1);
    const [text, filename] = download.mock.calls[0] as [string, string];
    expect(filename).toMatch(/^workflows-backup-\d{4}-\d{2}-\d{2}\.json$/);
    expect(text).toContain('workflow-graph-designer-backup');
    expect(screen.getByRole('status').textContent).toMatch(/Backed up 2 of 3 workflows\./);
    autosave.stop();
  });

  it('Import all adds new rows and reports counts; a non-backup file changes nothing', async () => {
    const user = userEvent.setup();
    const { backend, autosave } = renderWithPersistence(<WorkflowsDialog onClose={() => {}} />, undefined, seed);

    const singleFile = new File([JSON.stringify(fixtureDefinition())], 'single.workflow.json');
    await user.upload(screen.getByLabelText('Import all workflows file'), singleFile);
    expect(screen.getByRole('alert').textContent).toMatch(/doesn.t look like a workflow backup file/);
    const afterBadImport = backend.list();
    expect(afterBadImport.ok && afterBadImport.value).toHaveLength(2);

    const a = { ...fixtureDefinition(), id: 'bk-a', name: 'Backup A' };
    const bFile = new File([serializeBackup([a])], 'backup.json');
    await user.upload(screen.getByLabelText('Import all workflows file'), bFile);
    expect(screen.getByRole('status').textContent).toMatch(/Imported 1 workflow/);
    expect(screen.getByText('Backup A')).toBeInTheDocument();
    autosave.stop();
  });
});
