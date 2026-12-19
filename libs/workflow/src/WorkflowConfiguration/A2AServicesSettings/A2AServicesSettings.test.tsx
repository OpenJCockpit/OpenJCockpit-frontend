import { Route, Routes } from 'react-router';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { render } from '../../testUtils/render';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { withQueryClient } from '../../testUtils/queryClient';
import { A2AServicesSettings } from './A2AServicesSettings';
import * as workflowApi from '@openjcockpit/api';
import type { A2AService } from '@openjcockpit/api';

vi.mock('@openjcockpit/api', async (importOriginal) =>
  (await import('../../testUtils/mockApi')).automockApiClients(await importOriginal()),
);

function service(overrides: Partial<A2AService> = {}): A2AService {
  return {
    id: 'litellm',
    name: 'LiteLLM',
    type: 'litellm',
    source: 'CONFIGURATION',
    editable: false,
    baseUrl: 'http://litellm:4000',
    publicUrl: 'http://localhost:4100',
    hasApiKey: true,
    callerTokenUrl: 'http://keycloak:8080/token',
    callerClientId: 'openjcockpit-a2a',
    hasCallerClientSecret: true,
    status: 'OK',
    agentCount: 4,
    ...overrides,
  };
}

const acme = service({
  id: 'acme',
  name: 'Acme gateway',
  source: 'DASHBOARD',
  editable: true,
  baseUrl: 'https://gw.acme.example',
  publicUrl: null,
  callerTokenUrl: null,
  callerClientId: null,
  hasCallerClientSecret: false,
  status: 'UNAVAILABLE',
  message: 'Acme gateway: connection refused',
  agentCount: null,
});

async function renderSettings() {
  await act(async () => {
    render(withQueryClient(<A2AServicesSettings />));
  });
  // The query resolves on react-query's own scheduler, after act has returned.
  await waitFor(() => expect(screen.queryByText(/Loading A2A services/)).not.toBeInTheDocument());
}

function input(label: RegExp) {
  return screen.getByLabelText<HTMLInputElement>(label);
}

describe('A2AServicesSettings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(workflowApi.listA2AServices).mockResolvedValue([service(), acme]);
  });

  it('lists configured services read-only and added services with their status', async () => {
    await renderSettings();

    expect(screen.getByRole('heading', { name: 'A2A services' })).toBeInTheDocument();
    const rows = screen.getAllByRole('row');
    const litellm = within(rows[1]!);
    expect(litellm.getByText('LiteLLM')).toBeInTheDocument();
    expect(litellm.getByText('Reachable · 4 agents')).toBeInTheDocument();
    expect(litellm.getByText('Read-only')).toBeInTheDocument();
    expect(litellm.getByText('Caller identity: openjcockpit-a2a')).toBeInTheDocument();
    expect(litellm.queryByRole('button')).not.toBeInTheDocument();

    const added = within(rows[2]!);
    expect(added.getByText('Unreachable')).toBeInTheDocument();
    expect(added.getByText('Acme gateway: connection refused')).toBeInTheDocument();
    expect(added.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
  });

  it('adds a service and shows it in the list', async () => {
    const created = service({ ...acme, id: 'beta', name: 'Beta', status: 'OK', agentCount: 1 });
    vi.mocked(workflowApi.createA2AService).mockResolvedValue(created);
    await renderSettings();

    fireEvent.click(screen.getByRole('button', { name: '+ Add A2A service' }));
    fireEvent.change(input(/^Id/), { target: { value: 'beta' } });
    fireEvent.change(input(/^Name/), { target: { value: 'Beta' } });
    fireEvent.change(input(/^Base URL/), { target: { value: 'https://beta.example' } });
    fireEvent.change(input(/^API key/), { target: { value: 'sk-beta' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Add A2A service' }));
    });

    expect(workflowApi.createA2AService).toHaveBeenCalledWith({
      id: 'beta',
      type: 'litellm',
      name: 'Beta',
      baseUrl: 'https://beta.example',
      publicUrl: undefined,
      apiKey: 'sk-beta',
      callerTokenUrl: undefined,
      callerClientId: undefined,
      callerClientSecret: undefined,
    });
    expect(screen.getByText('A2A service "Beta" added.')).toBeInTheDocument();
    expect(screen.getByText('Reachable · 1 agent')).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Id/)).not.toBeInTheDocument();
  });

  it('requires an API key before adding', async () => {
    await renderSettings();
    fireEvent.click(screen.getByRole('button', { name: '+ Add A2A service' }));
    fireEvent.change(input(/^Id/), { target: { value: 'beta' } });
    fireEvent.change(input(/^Name/), { target: { value: 'Beta' } });
    fireEvent.change(input(/^Base URL/), { target: { value: 'https://beta.example' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add A2A service' }));

    expect(screen.getByRole('alert')).toHaveTextContent('API key is required.');
    expect(workflowApi.createA2AService).not.toHaveBeenCalled();
  });

  it('adds an agent runtime without an API key', async () => {
    vi.mocked(workflowApi.createA2AService).mockResolvedValue(
      service({
        ...acme,
        id: 'main',
        name: 'Main runtime',
        type: 'agent-runtime',
        hasApiKey: false,
        callerClientId: 'openjcockpit-a2a',
      }),
    );
    await renderSettings();
    fireEvent.click(screen.getByRole('button', { name: '+ Add A2A service' }));
    fireEvent.change(input(/^API key/), { target: { value: 'typed-by-mistake' } });
    fireEvent.click(screen.getByLabelText(/^Type/));
    fireEvent.click(screen.getByRole('option', { name: 'Agent runtime' }));
    expect(screen.getByText(/An OpenJCockpit agent runtime/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/^API key/)).not.toBeInTheDocument();
    fireEvent.change(input(/^Id/), { target: { value: 'main' } });
    fireEvent.change(input(/^Name/), { target: { value: 'Main runtime' } });
    fireEvent.change(input(/^Base URL/), { target: { value: 'http://runtime:8082' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Add A2A service' }));
    });

    expect(workflowApi.createA2AService).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'main', type: 'agent-runtime', apiKey: undefined }),
    );
    const row = within(screen.getByText('Main runtime').closest('tr')!);
    expect(row.getByText(/main · Agent runtime · added here/)).toBeInTheDocument();
    expect(row.queryByText(/API key/)).not.toBeInTheDocument();
  });

  it('cannot change the type of an existing service', async () => {
    vi.mocked(workflowApi.listA2AServices).mockResolvedValue([{ ...acme, type: 'agent-runtime' }]);
    await renderSettings();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(screen.getByLabelText(/^Type/)).toBeDisabled();
    expect(screen.queryByLabelText(/^API key/)).not.toBeInTheDocument();
  });

  it('edits a service without resending secrets and keeps its id fixed', async () => {
    vi.mocked(workflowApi.updateA2AService).mockResolvedValue({ ...acme, name: 'Acme renamed' });
    await renderSettings();

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(input(/^Id/)).toBeDisabled();
    expect(input(/^Id/).value).toBe('acme');
    fireEvent.change(input(/^Name/), { target: { value: 'Acme renamed' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save A2A service' }));
    });

    expect(workflowApi.updateA2AService).toHaveBeenCalledWith(
      'acme',
      expect.objectContaining({
        name: 'Acme renamed',
        apiKey: undefined,
        callerClientSecret: undefined,
      }),
    );
    expect(screen.getByText('Acme renamed')).toBeInTheDocument();
  });

  it('removes a service only after confirmation and shows why removal failed', async () => {
    vi.mocked(workflowApi.deleteA2AService).mockRejectedValueOnce(
      new Error(
        "A2A service 'acme' is used by workflow wf-1. Remove its agents from that workflow first.",
      ),
    );
    await renderSettings();

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(workflowApi.deleteA2AService).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByTestId('confirm-action-confirm'));
    });
    expect(screen.getByRole('alert')).toHaveTextContent('used by workflow wf-1');
    expect(screen.getByText('Acme gateway')).toBeInTheDocument();

    vi.mocked(workflowApi.deleteA2AService).mockResolvedValueOnce(undefined);
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await act(async () => {
      fireEvent.click(screen.getByTestId('confirm-action-confirm'));
    });
    await waitFor(() => expect(screen.queryByText('Acme gateway')).not.toBeInTheDocument());
    expect(workflowApi.deleteA2AService).toHaveBeenCalledWith('acme');
  });

  it('shows the error when the services cannot be loaded', async () => {
    vi.mocked(workflowApi.listA2AServices).mockRejectedValue(
      new Error('Agent service unreachable'),
    );
    await renderSettings();
    expect(screen.getByRole('alert')).toHaveTextContent('Agent service unreachable');
  });

  it('falls back to a generic message when loading fails with a non-Error', async () => {
    vi.mocked(workflowApi.listA2AServices).mockRejectedValue('boom');
    await renderSettings();
    expect(screen.getByRole('alert')).toHaveTextContent('Failed to load the A2A services.');
  });

  it('shows the empty state when the API returns no services', async () => {
    vi.mocked(workflowApi.listA2AServices).mockResolvedValue(undefined as unknown as A2AService[]);
    await renderSettings();
    expect(screen.getByText('No A2A services configured yet.')).toBeInTheDocument();
  });

  it('validates each required field when adding', async () => {
    await renderSettings();
    fireEvent.click(screen.getByRole('button', { name: '+ Add A2A service' }));
    const add = () => fireEvent.click(screen.getByRole('button', { name: 'Add A2A service' }));

    add();
    expect(screen.getByRole('alert')).toHaveTextContent('Id is required.');
    fireEvent.change(input(/^Id/), { target: { value: 'beta' } });
    add();
    expect(screen.getByRole('alert')).toHaveTextContent('Name is required.');
    fireEvent.change(input(/^Name/), { target: { value: 'Beta' } });
    add();
    expect(screen.getByRole('alert')).toHaveTextContent('Base URL is required.');
    expect(workflowApi.createA2AService).not.toHaveBeenCalled();
  });

  it('sends trimmed optional caller identity fields and the public URL', async () => {
    vi.mocked(workflowApi.createA2AService).mockResolvedValue(service({ ...acme, id: 'beta' }));
    await renderSettings();
    fireEvent.click(screen.getByRole('button', { name: '+ Add A2A service' }));
    fireEvent.change(input(/^Id/), { target: { value: 'beta' } });
    fireEvent.change(input(/^Name/), { target: { value: 'Beta' } });
    fireEvent.change(input(/^Base URL/), { target: { value: 'https://beta.example' } });
    fireEvent.change(input(/^Public URL/), { target: { value: ' https://pub.example ' } });
    fireEvent.change(input(/^API key/), { target: { value: 'sk' } });
    fireEvent.change(input(/^Caller token URL/), { target: { value: 'https://idp/token' } });
    fireEvent.change(input(/^Caller client id/), { target: { value: 'client' } });
    fireEvent.change(input(/^Caller client secret/), { target: { value: 'shh' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Add A2A service' }));
    });

    expect(workflowApi.createA2AService).toHaveBeenCalledWith({
      id: 'beta',
      type: 'litellm',
      name: 'Beta',
      baseUrl: 'https://beta.example',
      publicUrl: 'https://pub.example',
      apiKey: 'sk',
      callerTokenUrl: 'https://idp/token',
      callerClientId: 'client',
      callerClientSecret: 'shh',
    });
  });

  it('shows the saving state, then the error when saving fails, and cancels the form', async () => {
    let reject: (e: unknown) => void = () => undefined;
    vi.mocked(workflowApi.updateA2AService).mockReturnValue(
      new Promise((_, r) => {
        reject = r;
      }),
    );
    await renderSettings();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(screen.getByRole('heading', { name: 'Edit Acme gateway' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save A2A service' }));
    expect(screen.getByRole('button', { name: /Saving/ })).toBeDisabled();
    await act(async () => reject('nope'));
    expect(screen.getByRole('alert')).toHaveTextContent('Failed to save the A2A service.');

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('heading', { name: /Edit Acme/ })).not.toBeInTheDocument();
  });

  it('shows the error message when adding fails', async () => {
    vi.mocked(workflowApi.createA2AService).mockRejectedValue(new Error('Id already exists'));
    await renderSettings();
    fireEvent.click(screen.getByRole('button', { name: '+ Add A2A service' }));
    fireEvent.change(input(/^Id/), { target: { value: 'beta' } });
    fireEvent.change(input(/^Name/), { target: { value: 'Beta' } });
    fireEvent.change(input(/^Base URL/), { target: { value: 'https://beta.example' } });
    fireEvent.change(input(/^API key/), { target: { value: 'sk' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Add A2A service' }));
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Id already exists');
  });

  it('keeps a service when removal is declined and removes it once confirmed', async () => {
    vi.mocked(workflowApi.deleteA2AService).mockResolvedValue(undefined);
    await renderSettings();

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(screen.getByTestId('confirm-action-cancel'));
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await act(async () => {
      fireEvent.click(screen.getByTestId('confirm-action-confirm'));
    });
    expect(screen.getByText('A2A service "Acme gateway" deleted.')).toBeInTheDocument();
  });

  it('keeps the add and edit forms on their own screens, apart from the list', async () => {
    await renderSettings();
    expect(screen.queryByLabelText(/^Id/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '+ Add A2A service' }));
    expect(screen.getByRole('heading', { name: 'Add A2A service' })).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('table')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(input(/^Id/).value).toBe('acme');
  });

  it('falls back to a generic message when removal fails with a non-Error', async () => {
    vi.mocked(workflowApi.deleteA2AService).mockRejectedValue('x');
    await renderSettings();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await act(async () => {
      fireEvent.click(screen.getByTestId('confirm-action-confirm'));
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Failed to delete the A2A service.');
  });

  it('shows the public URL when it differs and prefills the edit form from the service', async () => {
    vi.mocked(workflowApi.listA2AServices).mockResolvedValue([
      {
        ...acme,
        publicUrl: 'https://public.acme.example',
        callerClientId: 'cid',
        hasApiKey: false,
      },
    ]);
    await renderSettings();
    expect(screen.getByText('public: https://public.acme.example')).toBeInTheDocument();
    expect(screen.getByText('No API key')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(input(/^Public URL/).value).toBe('https://public.acme.example');
    expect(input(/^Caller client id/).value).toBe('cid');
  });

  it('prefills an empty base URL when the service has none', async () => {
    vi.mocked(workflowApi.listA2AServices).mockResolvedValue([{ ...acme, baseUrl: null }]);
    await renderSettings();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(input(/^Base URL/).value).toBe('');
  });

  it('returns to the list when the host mounts it below a settings section', async () => {
    await act(async () => {
      render(
        withQueryClient(
          <Routes>
            <Route path="/settings/a2a/*" element={<A2AServicesSettings />} />
          </Routes>,
          { route: '/settings/a2a' },
        ),
      );
    });
    for (const open of ['+ Add A2A service', 'Edit']) {
      fireEvent.click(await screen.findByRole('button', { name: open }));
      expect(input(/^Id/)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(screen.getByRole('table')).toBeInTheDocument();
    }
  });

  describe('opened on an edit link', () => {
    async function renderAt(route: string) {
      await act(async () => {
        render(withQueryClient(<A2AServicesSettings />, { route }));
      });
    }

    it('waits for the list before showing the form', async () => {
      vi.mocked(workflowApi.listA2AServices).mockReturnValue(new Promise(() => undefined));
      await renderAt('/acme/edit');
      expect(screen.getByText(/Loading A2A services/)).toBeInTheDocument();
    });

    it('sends a read-only service back to the list', async () => {
      await renderAt('/litellm/edit');
      await waitFor(() =>
        expect(screen.getByRole('button', { name: '+ Add A2A service' })).toBeInTheDocument(),
      );
      expect(screen.queryByLabelText(/^Id/)).not.toBeInTheDocument();
    });

    it('sends an unknown service back to the list', async () => {
      await renderAt('/nope/edit');
      await waitFor(() =>
        expect(screen.getByRole('button', { name: '+ Add A2A service' })).toBeInTheDocument(),
      );
      expect(screen.queryByLabelText(/^Id/)).not.toBeInTheDocument();
    });
  });
});
