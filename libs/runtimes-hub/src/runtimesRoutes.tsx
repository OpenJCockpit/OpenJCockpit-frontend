import type { RouteObject } from 'react-router';
import { WithTranslations } from './registerTranslations';
import { RuntimeFrontend } from './RuntimeFrontend';
import { RuntimesPage } from './RuntimesPage';

/** Relative to the app route. Everything below a runtime's id belongs to that runtime's own frontend. */
export const runtimesRoutes: RouteObject[] = [
  {
    index: true,
    element: (
      <WithTranslations>
        <RuntimesPage />
      </WithTranslations>
    ),
  },
  {
    path: ':runtimeId/*',
    element: (
      <WithTranslations>
        <RuntimeFrontend />
      </WithTranslations>
    ),
  },
];
