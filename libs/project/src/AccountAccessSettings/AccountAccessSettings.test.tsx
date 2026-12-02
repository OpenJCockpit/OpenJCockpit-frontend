import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '@openjcockpit/api';
import type { ProjectAccountLink } from '@openjcockpit/api';
import { clickAsync } from '../testUtils';
import { project, renderHub } from '../testHub';
import AccountAccessSettings from './AccountAccessSettings';

vi.mock('@openjcockpit/api', async (importOriginal) =>
  (await import('../testUtils')).automockApiClients(await importOriginal()),
);

const KOEN: ProjectAccountLink = {
  accountId: 'sub-koen',
  displayName: 'Koen',
  assignedBy: 'tony',
  assignedAt: '2026-12-01T09:00:00Z',
};

async function renderAccess(links: ProjectAccountLink[] = []) {
  vi.mocked(api.listProjectAccountLinks).mockResolvedValue(links);
  const result = await renderHub(<AccountAccessSettings />, { selected: project() });
  await screen.findByRole('heading', { name: 'Linked accounts' });
  return result;
}

function accountIdField() {
  return screen.getByPlaceholderText('e.g. 3f2b8c1e-5d4a-4b6f-9e2d-1a7c8b9d0e1f');
}

describe('AccountAccessSettings', () => {
  beforeEach(() => vi.clearAllMocks());

  it('lists the accounts linked to the selected project', async () => {
    await renderAccess([KOEN]);

    expect(await screen.findByText('Koen')).toBeInTheDocument();
    expect(screen.getByText('sub-koen')).toBeInTheDocument();
    expect(screen.getByText(/By tony on/)).toBeInTheDocument();
    expect(api.listProjectAccountLinks).toHaveBeenCalledWith('p1', expect.anything());
  });

  it('explains that only administrators reach a project without linked accounts', async () => {
    await renderAccess();

    expect(await screen.findByTestId('account-links-empty')).toHaveTextContent(
      'only administrators can open this project',
    );
  });

  it('links a trimmed account id and clears the form', async () => {
    await renderAccess();
    vi.mocked(api.assignProjectAccount).mockResolvedValue({ ...KOEN, displayName: undefined });
    const submit = screen.getByRole('button', { name: 'Link account' });
    expect(submit).toBeDisabled();

    fireEvent.change(accountIdField(), { target: { value: '  sub-koen  ' } });
    await clickAsync(submit);

    expect(api.assignProjectAccount).toHaveBeenCalledWith('p1', {
      accountId: 'sub-koen',
      displayName: undefined,
    });
    expect(await screen.findByText('sub-koen')).toBeInTheDocument();
    expect(accountIdField()).toHaveValue('');
  });

  it('keeps the input and shows the server message when linking fails', async () => {
    await renderAccess();
    vi.mocked(api.assignProjectAccount).mockRejectedValue(
      new Error('Account sub-koen is already linked to this project'),
    );

    fireEvent.change(accountIdField(), { target: { value: 'sub-koen' } });
    fireEvent.change(screen.getByPlaceholderText('Optional, e.g. Koen de Vries'), {
      target: { value: 'Koen' },
    });
    await clickAsync(screen.getByRole('button', { name: 'Link account' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('already linked');
    expect(accountIdField()).toHaveValue('sub-koen');
  });

  it('removes a linked account after confirmation', async () => {
    await renderAccess([KOEN]);
    vi.mocked(api.revokeProjectAccount).mockResolvedValue();

    await clickAsync(await screen.findByRole('button', { name: 'Remove access for Koen' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('can no longer open Beta');
    await clickAsync(within(dialog).getByRole('button', { name: 'Remove access' }));

    expect(api.revokeProjectAccount).toHaveBeenCalledWith('p1', 'sub-koen');
    await waitFor(() => expect(screen.queryByText('sub-koen')).not.toBeInTheDocument());
  });

  it('reports a failed removal and keeps the account listed', async () => {
    await renderAccess([KOEN]);
    vi.mocked(api.revokeProjectAccount).mockRejectedValue(new Error('500'));

    await clickAsync(await screen.findByRole('button', { name: 'Remove access for Koen' }));
    await clickAsync(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remove access' }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('500');
    expect(screen.getByText('sub-koen')).toBeInTheDocument();
  });

  it('shows a load error', async () => {
    vi.mocked(api.listProjectAccountLinks).mockRejectedValue(
      new Error('Failed to load linked accounts'),
    );
    await renderHub(<AccountAccessSettings />, { selected: project() });

    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to load linked accounts');
  });
  it('names an account without a display name by its id and disables linking while it runs', async () => {
    await renderAccess([{ ...KOEN, displayName: undefined }]);
    vi.mocked(api.assignProjectAccount).mockReturnValue(new Promise(() => {}));

    expect(
      await screen.findByRole('button', { name: 'Remove access for sub-koen' }),
    ).toBeInTheDocument();
    fireEvent.change(accountIdField(), { target: { value: 'sub-new' } });
    await clickAsync(screen.getByRole('button', { name: 'Link account' }));

    expect(await screen.findByRole('button', { name: 'Linking…' })).toBeDisabled();
  });

  it('falls back to its own message when the failure carries none', async () => {
    vi.mocked(api.listProjectAccountLinks).mockRejectedValue('offline');
    await renderHub(<AccountAccessSettings />, { selected: project() });

    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to load linked accounts.');
  });
});
