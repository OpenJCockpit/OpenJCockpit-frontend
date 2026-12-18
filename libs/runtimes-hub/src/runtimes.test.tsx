import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider, useParams } from 'react-router';
import { axe } from 'vitest-axe';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  deleteAgentRuntime,
  listAgentRuntimes,
  SERVICE_UNAVAILABLE,
} from '@openjcockpit/api';
import {
  ADMIN_PERMISSION,
  isAppDefinition,
  RemoteAppLoaderContext,
  type LoadRemoteApp,
} from '@openjcockpit/hub-contract';
import { FakeHubSession, FakeHubSessionProvider } from '@openjcockpit/hub-contract/testing';
import { createI18n, I18nProvider, type Locale } from '@openjcockpit/i18n';
import { runtimesApp } from './index';

vi.mock('@openjcockpit/api', async (original) => ({
  ...(await original<object>()),
  listAgentRuntimes: vi.fn(),
  deleteAgentRuntime: vi.fn(),
}));

const list = vi.mocked(listAgentRuntimes);
const remove = vi.mocked(deleteAgentRuntime);
const UP = {
  id: 'main',
  name: 'Runtime one',
  status: 'UP' as const,
  registeredAt: '2026-12-16T10:00:00Z',
  lastHeartbeatAt: '2026-12-16T10:00:00Z',
};
const DOWN = { ...UP, id: 'second', name: 'Runtime two', status: 'DOWN' as const };

function Frontend() {
  return <h1>frontend of {useParams().runtimeId}</h1>;
}
const loader = vi.fn<LoadRemoteApp>();

async function renderApp(
  path = '/runtime-management',
  locale: Locale = 'en',
  permissions = [ADMIN_PERMISSION],
) {
  const router = createMemoryRouter(
    [
      { path: '/runtime-management/*', children: await runtimesApp.loadRoutes() },
      { path: '/home', element: <p>home</p> },
    ],
    { initialEntries: [path] },
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <I18nProvider i18n={createI18n({ locale, resources: {} })}>
      <QueryClientProvider client={client}>
        <RemoteAppLoaderContext.Provider value={loader}>
          <FakeHubSessionProvider session={new FakeHubSession(permissions)}>
            <RouterProvider router={router} />
          </FakeHubSessionProvider>
        </RemoteAppLoaderContext.Provider>
      </QueryClientProvider>
    </I18nProvider>,
  );
}

beforeEach(() => {
  remove.mockReset().mockResolvedValue(undefined);
  list.mockReset().mockResolvedValue([UP, DOWN]);
  loader.mockReset().mockResolvedValue({
    ...runtimesApp,
    loadRoutes: () => Promise.resolve([{ index: true, element: <Frontend /> }]),
  });
});

describe('runtime management', () => {
  it('is a menu entry', () => {
    expect(isAppDefinition(runtimesApp)).toBe(true);
    expect(runtimesApp).toMatchObject({ route: '/runtime-management', showInNav: true });
  });

  it('shows name and status, and opens the frontend of a runtime that is up', async () => {
    const { container } = await renderApp();
    expect(await screen.findByText('Runtime one')).toBeVisible();
    expect(screen.getByText('Up')).toBeVisible();
    expect(screen.getByText('Down')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Manage Runtime two' })).toBeDisabled();
    expect((await axe(container)).violations).toEqual([]);
    fireEvent.click(screen.getByRole('link', { name: 'Manage Runtime one' }));
    expect(await screen.findByRole('heading', { name: 'frontend of main' })).toBeVisible();
    expect(loader).toHaveBeenCalledWith(
      'runtime-main',
      '/api/agent-runtimes/main/ui/mf-manifest.json',
    );
  });

  it('deletes a runtime that is down, after confirmation', async () => {
    const { container } = await renderApp();
    fireEvent.click(await screen.findByRole('button', { name: 'Delete Runtime two' }));
    expect(screen.queryByRole('button', { name: 'Delete Runtime one' })).not.toBeInTheDocument();
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/Runtime two is removed from this list/)).toBeVisible();
    expect((await axe(container)).violations).toEqual([]);
    expect(remove).not.toHaveBeenCalled();
    list.mockResolvedValue([UP]);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Runtime two deleted.')).toBeVisible();
    expect(remove).toHaveBeenCalledWith('second');
    await waitFor(() => expect(screen.queryByText('Runtime two')).not.toBeInTheDocument());
  });

  it.each([
    [new ApiError('x', 409), /is up again, so it was not deleted/],
    [new Error('x'), 'Runtime two could not be deleted.'],
  ])('explains why a runtime was not deleted', async (error, text) => {
    remove.mockRejectedValue(error);
    await renderApp();
    fireEvent.click(await screen.findByRole('button', { name: 'Delete Runtime two' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(text);
  });

  it('offers no delete to a user who is not an admin', async () => {
    await renderApp(undefined, undefined, ['openjcockpit-viewer']);
    expect(await screen.findByText('Runtime two')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Delete Runtime two' })).not.toBeInTheDocument();
  });

  it('explains an empty list, in the language of the user', async () => {
    list.mockResolvedValue([]);
    await renderApp('/runtime-management', 'nl');
    expect(await screen.findByText('Nog geen runtimes')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Terug' }));
    expect(await screen.findByText('home')).toBeVisible();
  });

  it.each([
    [new ApiError('x', 502, SERVICE_UNAVAILABLE), /platform is not reachable/],
    [new Error('x'), 'The runtimes could not be loaded.'],
  ])('reports a failed load and retries', async (error, text) => {
    list.mockRejectedValueOnce(error);
    await renderApp();
    expect(await screen.findByText(text)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Runtime one')).toBeVisible();
  });

  it('offers a retry and a way back when a frontend does not load', async () => {
    loader.mockRejectedValueOnce(new Error('down')).mockRejectedValueOnce(new Error('down'));
    await renderApp('/runtime-management/main');
    expect(await screen.findByText(/could not be loaded/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'All runtimes' }));
    fireEvent.click(await screen.findByRole('link', { name: 'Manage Runtime one' }));
    expect(await screen.findByText(/could not be loaded/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'frontend of main' })).toBeVisible();
  });
});
