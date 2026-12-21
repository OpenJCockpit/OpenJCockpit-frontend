import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ApiError,
  deleteAgentRuntime,
  isServiceUnavailable,
  listAgentRuntimes,
  queryKeys,
  type AgentRuntime,
} from '@openjcockpit/api';
import { ADMIN_PERMISSION, DASHBOARD_PATH, useCan, useHubHeader } from '@openjcockpit/hub-contract';
import { useFormatters, useTranslation } from '@openjcockpit/i18n';
import {
  ActionRow,
  Button,
  EmptyState,
  HubPage,
  ListRow,
  Panel,
  PanelBody,
  PanelHeader,
  PanelTitle,
  QueryState,
  StatusChip,
  StatusMessage,
  ToastRegion,
  buttonClass,
  useConfirmDialog,
  useToasts,
} from '@openjcockpit/ui';
import { RUNTIMES_ROUTE } from './runtimesApp';

/** As often as the platform checks the runtimes. */
const REFRESH_MS = 10_000;

/** Every runtime that registered, whether it is up, and a button to its own management frontend. */
export function RuntimesPage() {
  const { t } = useTranslation('runtimes');
  const { formatDateTime } = useFormatters();
  const navigate = useNavigate();
  const runtimes = useQuery({
    queryKey: queryKeys.agentRuntimes,
    queryFn: ({ signal }) => listAgentRuntimes(signal),
    refetchInterval: REFRESH_MS,
  });
  const client = useQueryClient();
  const isAdmin = useCan(ADMIN_PERMISSION);
  const { confirm, dialog } = useConfirmDialog();
  const { toasts, show, dismiss } = useToasts();
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const remove = async ({ id, name }: AgentRuntime) => {
    setDeleteError(null);
    try {
      await deleteAgentRuntime(id);
      show(t('delete.done', { name }));
    } catch (error) {
      const isUp = error instanceof ApiError && error.status === 409;
      setDeleteError(isUp ? t('delete.isUp', { name }) : t('delete.failed', { name }));
    }
    await client.invalidateQueries({ queryKey: queryKeys.agentRuntimes });
  };
  const askDelete = (runtime: AgentRuntime) =>
    confirm({
      title: t('delete.title'),
      message: t('delete.message', { name: runtime.name }),
      confirmLabel: t('delete.action'),
      cancelLabel: t('delete.cancel'),
      busyLabel: t('delete.busy'),
      onConfirm: () => remove(runtime),
    });

  return (
    <HubPage
      eyebrow={t('eyebrow')}
      title={t('title')}
      header={useHubHeader()}
      onBack={() => void navigate(DASHBOARD_PATH)}
      backTitle={t('back')}
    >
      <Panel>
        <PanelHeader>
          <PanelTitle>{t('list.title')}</PanelTitle>
        </PanelHeader>
        <PanelBody>
          <StatusMessage>{t('list.hint')}</StatusMessage>
          {deleteError && (
            <StatusMessage role="alert" variant="error">
              {deleteError}
            </StatusMessage>
          )}
          <QueryState
            query={runtimes}
            loadFailed={
              isServiceUnavailable(runtimes.error) ? t('list.unavailable') : t('list.loadFailed')
            }
            retryLabel={t('retry')}
            loadingLabel={t('loading')}
            isEmpty={(rows) => rows.length === 0}
            empty={<EmptyState title={t('list.empty')} hint={t('list.emptyHint')} />}
          >
            {(rows) =>
              rows.map((runtime) => {
                const up = runtime.status === 'UP';
                const label = t('list.manage', { name: runtime.name });
                return (
                  <ListRow key={runtime.id}>
                    <div>
                      <b>{runtime.name}</b>
                      <small>
                        {t('list.details', {
                          id: runtime.id,
                          time: formatDateTime(runtime.lastHeartbeatAt),
                        })}
                      </small>
                    </div>
                    <StatusChip
                      label={up ? t('status.up') : t('status.down')}
                      kind={up ? 'ok' : 'error'}
                    />
                    {up ? (
                      <Link
                        className={buttonClass({ variant: 'secondary' })}
                        aria-label={label}
                        to={`${RUNTIMES_ROUTE}/${runtime.id}`}
                      >
                        {t('list.open')}
                      </Link>
                    ) : (
                      <ActionRow>
                        <Button variant="secondary" aria-label={label} disabled>
                          {t('list.open')}
                        </Button>
                        {isAdmin && (
                          <Button
                            variant="danger"
                            aria-label={t('delete.named', { name: runtime.name })}
                            onClick={() => askDelete(runtime)}
                          >
                            {t('delete.action')}
                          </Button>
                        )}
                      </ActionRow>
                    )}
                  </ListRow>
                );
              })
            }
          </QueryState>
        </PanelBody>
      </Panel>
      {dialog}
      <ToastRegion toasts={toasts} onDismiss={dismiss} dismissLabel={t('dismiss')} />
    </HubPage>
  );
}
