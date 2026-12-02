import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import * as api from '@openjcockpit/api';
import { chooseOption, optionLabels } from '@openjcockpit/ui/testing';
import { controltowerRoutes } from '../controltowerRoutes';
import { ct, renderRoutes, SPEC_DISPATCHED, SPEC_DRAFT } from '../testUtils';

describe('dispatch queue', () => {
  const path = '/controltower/queue';

  /** Waits for the workflows, then confirms the dialog. */
  async function dispatchThroughDialog() {
    const button = await screen.findByRole('button', { name: 'Dispatch ready specs' });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Dispatch ready specs' }));
    return dialog;
  }

  const workflowSelect = () => screen.findByRole('combobox', { name: /Workflow/ });

  it('dispatches to the spec queue with the implementation workflow by default', async () => {
    ct.dispatchControlTowerSpecs.mockResolvedValue([
      { specId: 's2', result: 'QUEUED', queueItemId: 'q1' },
    ]);
    renderRoutes(controltowerRoutes, { path });
    await waitFor(async () => expect(await workflowSelect()).toHaveTextContent('Implement spec'));
    expect(optionLabels(await workflowSelect())).toEqual(['Other workflow', 'Implement spec']);
    await dispatchThroughDialog();
    expect(await screen.findByText('Queued')).toBeInTheDocument();
    expect(ct.dispatchControlTowerSpecs).toHaveBeenCalledWith('cp1', 'wf-spec-implement');
    expect(screen.getByRole('link', { name: 'Open the spec queue' })).toHaveAttribute(
      'href',
      '/spec-queue',
    );
  });

  it('dispatches with the workflow the user picks', async () => {
    ct.dispatchControlTowerSpecs.mockResolvedValue([]);
    renderRoutes(controltowerRoutes, { path });
    await waitFor(async () => expect(await workflowSelect()).toHaveTextContent('Implement spec'));
    chooseOption(await workflowSelect(), 'Other workflow');
    await dispatchThroughDialog();
    await waitFor(() =>
      expect(ct.dispatchControlTowerSpecs).toHaveBeenCalledWith('cp1', 'wf-other'),
    );
  });

  it('falls back to the first workflow without the implementation workflow', async () => {
    vi.mocked(api.listWorkflows).mockResolvedValue([
      { id: 'wf-only', name: 'Only', projectName: '', promptRequired: false },
    ] as unknown as api.WorkflowDefinition[]);
    renderRoutes(controltowerRoutes, { path });
    await waitFor(async () => expect(await workflowSelect()).toHaveTextContent('Only'));
  });

  it('shows why a dispatch failed', async () => {
    ct.dispatchControlTowerSpecs.mockRejectedValue(new Error('Dispatch freeze is on'));
    renderRoutes(controltowerRoutes, { path });
    await dispatchThroughDialog();
    expect(await screen.findByRole('alert')).toHaveTextContent('Dispatch freeze is on');
  });

  it('hides the dispatch from a viewer', async () => {
    renderRoutes(controltowerRoutes, { path, permissions: [] });
    await screen.findByText('Logout');
    expect(screen.queryByRole('button', { name: 'Dispatch ready specs' })).toBeNull();
  });

  it('shows the empty and error states', async () => {
    ct.getControlTowerQueueProposal.mockResolvedValueOnce([]);
    const first = renderRoutes(controltowerRoutes, { path });
    expect(await screen.findByText(/Approve specs or finish/)).toBeInTheDocument();
    first.unmount();
    ct.getControlTowerQueueProposal.mockRejectedValue(new Error('x'));
    renderRoutes(controltowerRoutes, { path });
    expect(await screen.findByText('Failed to load the dispatch queue.')).toBeInTheDocument();
  });

  it('explains why the dispatch is disabled', async () => {
    vi.mocked(api.listWorkflows).mockResolvedValue([]);
    const first = renderRoutes(controltowerRoutes, { path });
    expect(await screen.findByText(/No workflow can run specs/)).toBeInTheDocument();
    first.unmount();
    vi.mocked(api.listWorkflowGroups).mockRejectedValue(new Error('down'));
    const second = renderRoutes(controltowerRoutes, { path });
    expect(await screen.findByText('Failed to load the workflows.')).toBeInTheDocument();
    second.unmount();
    ct.getControlTowerQueueProposal.mockResolvedValue([]);
    renderRoutes(controltowerRoutes, { path });
    expect((await screen.findAllByText(/no spec is ready yet/))[0]).toBeInTheDocument();
  });

  it('lists the specs that will be sent in the confirmation', async () => {
    renderRoutes(controltowerRoutes, { path });
    const button = await screen.findByRole('button', { name: 'Dispatch ready specs' });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Logout')).toBeInTheDocument();
    expect(within(dialog).getByText(/adds 1 spec to the spec queue/)).toBeInTheDocument();
    expect(ct.dispatchControlTowerSpecs).not.toHaveBeenCalled();
  });

  it('shows one row per spec with the result and its reason', async () => {
    ct.listControlTowerSpecs.mockResolvedValue([SPEC_DRAFT, SPEC_DISPATCHED]);
    ct.dispatchControlTowerSpecs.mockResolvedValue([
      { specId: 's2', result: 'QUEUED', queueItemId: 'q1' },
      {
        specId: 's1',
        result: 'NOT_ON_BASE_BRANCH',
        message: 'merge branch spec/001-login first',
      },
    ]);
    renderRoutes(controltowerRoutes, { path });
    await dispatchThroughDialog();
    const status = await waitFor(() => {
      const found = screen.getAllByRole('status').find((el) => el.querySelector('li'));
      if (!found) throw new Error('no dispatch outcome yet');
      return found;
    });
    const rows = within(status).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('Logout');
    expect(rows[0]).toHaveTextContent('Queued');
    expect(rows[1]).toHaveTextContent('Login page');
    expect(rows[1]).toHaveTextContent('Not merged yet');
    expect(rows[1]).toHaveTextContent('merge branch spec/001-login first');
  });

  it('keeps the last outcomes after leaving the page and links each to its spec', async () => {
    ct.listControlTowerSpecs.mockResolvedValue([SPEC_DRAFT, SPEC_DISPATCHED]);
    ct.dispatchControlTowerSpecs.mockResolvedValue([{ specId: 's2', result: 'QUEUED' }]);
    const first = renderRoutes(controltowerRoutes, { path });
    await dispatchThroughDialog();
    const link = await screen.findByRole('link', { name: 'Logout' });
    expect(link).toHaveAttribute('href', '/controltower/specs/s2');
    first.unmount();

    renderRoutes(controltowerRoutes, { path });
    expect(await screen.findByRole('link', { name: 'Logout' })).toBeInTheDocument();
    expect(screen.getByText('Queued')).toBeInTheDocument();
  });

  it('lists approved specs that wait on a predecessor', async () => {
    ct.listControlTowerSpecs.mockResolvedValue([
      SPEC_DRAFT,
      { ...SPEC_DISPATCHED, id: 's3', title: 'Profile', status: 'APPROVED', dependsOn: ['s1'] },
      { ...SPEC_DISPATCHED, id: 's2', title: 'Logout', status: 'APPROVED', dependsOn: [] },
    ]);
    renderRoutes(controltowerRoutes, { path });
    const section = await screen.findByRole('region', { name: 'Waiting on predecessors' });
    expect(within(section).getByText('Profile')).toBeInTheDocument();
    expect(within(section).queryByText('Logout')).toBeNull();
    expect(within(section).getByRole('link', { name: 'Login page' })).toHaveAttribute(
      'href',
      '/controltower/specs/s1',
    );
  });

  it('names several unfinished predecessors, including one that does not exist', async () => {
    ct.listControlTowerSpecs.mockResolvedValue([
      SPEC_DRAFT,
      {
        ...SPEC_DISPATCHED,
        id: 's3',
        title: 'Profile',
        status: 'APPROVED',
        dependsOn: ['s1', 'ghost'],
      },
    ]);
    renderRoutes(controltowerRoutes, { path });
    const section = await screen.findByRole('region', { name: 'Waiting on predecessors' });
    expect(within(section).getByRole('link', { name: 'Login page' })).toBeInTheDocument();
    expect(within(section).getByRole('link', { name: 'ghost' })).toBeInTheDocument();
  });

  it('shows a refused spec as neutral and an unknown result by its code', async () => {
    ct.getControlTowerQueueProposal.mockResolvedValue([
      { specId: 's2', title: 'Logout', specFile: '002-logout/spec.md', priority: 1, reason: 'ok' },
    ]);
    ct.dispatchControlTowerSpecs.mockResolvedValue([
      { specId: 's2', result: 'REJECTED', message: 'WORKFLOW_NOT_FOUND: Workflow not found' },
      { specId: 's9', result: 'SOMETHING_NEW' },
    ]);
    renderRoutes(controltowerRoutes, { path });
    await dispatchThroughDialog();
    expect(await screen.findByText('Refused')).toBeInTheDocument();
    expect(screen.getByText('SOMETHING_NEW')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 's9' })).toBeInTheDocument();
  });

  it('shows no earlier outcomes when the browser storage cannot be read', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    try {
      renderRoutes(controltowerRoutes, { path });
      await screen.findByText('Logout');
      expect(screen.queryByRole('link', { name: 'Logout' })).toBeNull();
    } finally {
      vi.restoreAllMocks();
    }
  });
});
