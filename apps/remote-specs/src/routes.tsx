import { lazy, Suspense, type ReactNode } from 'react';
import { Outlet, useNavigate, useParams, type RouteObject } from 'react-router';
import {
  AddToQueueDialog,
  SpecQueueDashboard,
  WithSpecQueueTranslations,
} from '@openjcockpit/spec-queue';
import { SpecFilesDashboard, WithSpecFilesTranslations } from '@openjcockpit/spec-files';
import { WithWorkflowTranslations, WorkflowDashboard } from '@openjcockpit/workflow';
import {
  DASHBOARD_PATH,
  RequireProject,
  useHubHeader,
  useSelectedProject,
  useSettingsLink,
} from '@openjcockpit/hub-contract';
import { useTranslation } from '@openjcockpit/i18n';
import { StatusMessage } from '@openjcockpit/ui';
import { isGraphDesignerEnabled } from './graphDesignerFlag';
import { workflowRunPath } from './routePaths';

// Lazy so React Flow and ELK stay out of the remote's main chunk.
const GraphDesignerPanel = lazy(() => import('./GraphDesignerPanel'));

function GraphDesigner() {
  const { t } = useTranslation('workflow');
  return (
    <Suspense
      fallback={<StatusMessage variant="loading">{t('design.graphLoading')}</StatusMessage>}
    >
      <GraphDesignerPanel />
    </Suspense>
  );
}

/** Every page needs a project: without one the user is sent to project selection and back. */
function projectRoute(translations: (props: { children: ReactNode }) => ReactNode): {
  element: ReactNode;
} {
  const Translations = translations;
  return {
    element: (
      <RequireProject>
        <Translations>
          <Outlet />
        </Translations>
      </RequireProject>
    ),
  };
}

function useBack() {
  const navigate = useNavigate();
  return () => void navigate(DASHBOARD_PATH);
}

function SpecFilesPage() {
  const project = useSelectedProject();
  return (
    <SpecFilesDashboard
      project={project}
      onBack={useBack()}
      header={useHubHeader()}
      renderAddToQueue={({ project: target, fixedSpecFile, onAdded, onCancel }) => (
        <WithSpecQueueTranslations>
          <AddToQueueDialog
            project={target}
            fixedSpecFile={fixedSpecFile}
            onAdded={onAdded}
            onCancel={onCancel}
          />
        </WithSpecQueueTranslations>
      )}
    />
  );
}

function SpecQueuePage() {
  const project = useSelectedProject();
  const navigate = useNavigate();
  const settingsLink = useSettingsLink('spec-queue');
  return (
    <SpecQueueDashboard
      project={project}
      onBack={useBack()}
      header={useHubHeader()}
      onOpenRun={(workflowId, runId) => void navigate(workflowRunPath(workflowId, runId))}
      onSettings={settingsLink ? () => void navigate(settingsLink) : undefined}
    />
  );
}

function WorkflowPage() {
  const project = useSelectedProject();
  const { workflowId, runId } = useParams();
  return (
    <WorkflowDashboard
      key={`${workflowId ?? ''}/${runId ?? ''}`}
      project={project}
      initialExecution={workflowId && runId ? { workflowId, runId } : undefined}
      onBack={useBack()}
      header={useHubHeader()}
      renderGraphDesigner={isGraphDesignerEnabled() ? () => <GraphDesigner /> : undefined}
    />
  );
}

/** Relative to each app route, which the host mounts as `<route>/*`. */
export const specFilesRoutes: RouteObject[] = [
  {
    ...projectRoute(WithSpecFilesTranslations),
    children: [{ index: true, element: <SpecFilesPage /> }],
  },
];

export const specQueueRoutes: RouteObject[] = [
  {
    ...projectRoute(WithSpecQueueTranslations),
    children: [{ index: true, element: <SpecQueuePage /> }],
  },
];

export const workflowRoutes: RouteObject[] = [
  {
    ...projectRoute(WithWorkflowTranslations),
    children: [
      { index: true, element: <WorkflowPage /> },
      { path: ':workflowId/runs/:runId', element: <WorkflowPage /> },
    ],
  },
];
