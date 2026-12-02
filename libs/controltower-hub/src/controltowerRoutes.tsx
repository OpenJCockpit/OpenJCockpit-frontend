import { Outlet, type RouteObject } from 'react-router';
import { RequireProject } from '@openjcockpit/hub-contract';
import { ControlTowerShell } from './ControlTowerShell/ControlTowerShell';
import { interviewDetailRoute, pageRoute, pages, specDetailRoute } from './pages';
import { WithTranslations } from './registerTranslations';

/** Relative to the app route, which the host mounts as `/controltower/*`. Templates are global; the rest need a selected project. */
export const controltowerRoutes: RouteObject[] = [
  {
    element: (
      <WithTranslations>
        <ControlTowerShell />
      </WithTranslations>
    ),
    children: [
      ...pages.filter((page) => page.scope === 'global').map(pageRoute),
      {
        element: (
          <RequireProject>
            <Outlet />
          </RequireProject>
        ),
        children: [
          ...pages.filter((page) => page.scope === 'project').map(pageRoute),
          interviewDetailRoute,
          specDetailRoute,
        ],
      },
    ],
  },
];
