import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@openjcockpit/ui/styles.scss';
import { createI18n, detectLocale, I18nProvider } from '@openjcockpit/i18n';
import { runtimesApp } from '@openjcockpit/runtimes-hub';
import { FakeHubSession, FakeHubSessionProvider } from '@openjcockpit/hub-contract/testing';
// Keeps the app entry (and so the contract import) reachable for the shared-dependency crawl.
import './app-entry';

// Standalone dev harness: runs the app without the host, behind a fake session.
const routes = await runtimesApp.loadRoutes();
const router = createBrowserRouter([{ path: `${runtimesApp.route}/*`, children: routes }]);
const i18n = createI18n({ locale: detectLocale(), resources: {} });
const queryClient = new QueryClient();

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <I18nProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <FakeHubSessionProvider session={new FakeHubSession()}>
          <RouterProvider router={router} />
        </FakeHubSessionProvider>
      </QueryClientProvider>
    </I18nProvider>
  </StrictMode>,
);
