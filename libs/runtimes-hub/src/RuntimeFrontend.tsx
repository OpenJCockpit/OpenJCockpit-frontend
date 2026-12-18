import { useNavigate, useParams, useRoutes, type RouteObject } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { agentRuntimeManifestUrl } from '@openjcockpit/api';
import { useHubHeader, useRemoteAppLoader } from '@openjcockpit/hub-contract';
import { useTranslation } from '@openjcockpit/i18n';
import { Button, EmptyState, HubPage, LoadingState } from '@openjcockpit/ui';
import { RUNTIMES_ROUTE } from './runtimesApp';

function Routes({ routes }: { routes: RouteObject[] }) {
  return useRoutes(routes);
}

/** Loads the management frontend that the runtime in the URL serves itself, and mounts it here. */
export function RuntimeFrontend() {
  const { runtimeId = '' } = useParams();
  const { t } = useTranslation('runtimes');
  const navigate = useNavigate();
  const header = useHubHeader();
  const loadApp = useRemoteAppLoader();
  const frontend = useQuery({
    queryKey: ['runtime-frontend', runtimeId],
    queryFn: async () => {
      const app = await loadApp(`runtime-${runtimeId}`, agentRuntimeManifestUrl(runtimeId));
      return app.loadRoutes();
    },
    // Code, not data: loaded once per page visit.
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
  });
  if (frontend.data) return <Routes key={runtimeId} routes={frontend.data} />;

  const back = () => void navigate(RUNTIMES_ROUTE);
  return (
    <HubPage
      eyebrow={t('title')}
      title={runtimeId}
      header={header}
      onBack={back}
      backTitle={t('back')}
    >
      {frontend.isError && !frontend.isFetching ? (
        <EmptyState
          title={t('frontend.loadFailed')}
          hint={t('frontend.hint')}
          action={
            <>
              <Button variant="primary" onClick={() => void frontend.refetch()}>
                {t('retry')}
              </Button>
              <Button variant="secondary" onClick={back}>
                {t('frontend.allRuntimes')}
              </Button>
            </>
          }
        />
      ) : (
        <LoadingState>{t('loading')}</LoadingState>
      )}
    </HubPage>
  );
}
