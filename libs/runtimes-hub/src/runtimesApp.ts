import type { AppDefinition } from '@openjcockpit/hub-contract';

export const RUNTIMES_ROUTE = '/runtime-management';

/**
 * The agent runtimes that registered with the platform, and the way into each one's own management frontend. Every
 * signed-in user may read, as in the backend; a runtime's frontend hides what its user may not change.
 */
export const runtimesApp: AppDefinition = {
  id: 'runtimes',
  labelKey: 'siteHeader.nav.runtimes',
  icon: 'cube',
  route: RUNTIMES_ROUTE,
  order: 80,
  requiredPermissions: [],
  showInNav: true,
  loadRoutes: () => import('./runtimesRoutes').then((m) => m.runtimesRoutes),
};
