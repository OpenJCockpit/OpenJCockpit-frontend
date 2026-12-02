import type { AppDefinition } from '@openjcockpit/hub-contract';
import { CONTROLTOWER_QUEUE_PATH, CONTROLTOWER_ROUTE } from './routePaths';

/**
 * Specification operations: discovery interviews, dependency-aware specs and governed dispatch to the spec queue.
 * Everyone signed in may read (`requiredPermissions` is empty, as in the backend); the pages hide write actions.
 */
export const controltowerApp: AppDefinition = {
  id: 'controltower',
  labelKey: 'siteHeader.nav.controltower',
  icon: 'controltower',
  route: CONTROLTOWER_ROUTE,
  order: 45,
  requiredPermissions: [],
  showInNav: true,
  loadRoutes: () => import('./controltowerRoutes').then((m) => m.controltowerRoutes),
  widgets: [
    {
      id: 'controltower-queue',
      titleKey: 'apps.controltower.widgetTitle',
      sourceAppId: 'controltower',
      requiredPermissions: [],
      defaultFor: [],
      link: CONTROLTOWER_QUEUE_PATH,
      cols: 1,
      minCols: 1,
      rows: 2,
      component: () => import('./contributions/QueueWidget'),
    },
  ],
};
