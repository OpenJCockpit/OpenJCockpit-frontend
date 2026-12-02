import { useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { useSelectedProject } from '@openjcockpit/hub-contract';
import { useTranslation } from '@openjcockpit/i18n';
import {
  ActionRow,
  Button,
  Panel,
  PanelBody,
  PanelHeader,
  PanelTitle,
  SelectField,
  StatusChip,
  StatusMessage,
  buttonClass,
  useConfirmDialog,
} from '@openjcockpit/ui';
import {
  dispatchControlTowerSpecs,
  listWorkflowGroups,
  listWorkflows,
  queryKeys,
  workflowsForProject,
  type ControlTowerDispatchOutcome,
  type ControlTowerQueueCandidate,
  type ControlTowerSpec,
  type WorkflowDefinition,
} from '@openjcockpit/api';
import { useProjectMutation } from '../hooks';
import { SPEC_QUEUE_PATH, specPath } from '../routePaths';
import { useWriteAccess } from '../useWriteAccess';

interface Props {
  projectId: string;
  /** The specs ready to dispatch, in queue order. */
  ready: ControlTowerQueueCandidate[];
  /** All specs, to name the specs in an outcome. */
  specs?: ControlTowerSpec[];
}

/** The implementation workflow the spec queue runs by default, when the project may use it. */
const PREFERRED_WORKFLOW_ID = 'wf-spec-implement';

const outcomesKey = (projectId: string) => `controltower.dispatchOutcomes.${projectId}`;

/** The last outcomes survive navigation within the session; storage failures just mean none. */
function loadOutcomes(projectId: string): ControlTowerDispatchOutcome[] | null {
  try {
    const raw = sessionStorage.getItem(outcomesKey(projectId));
    return raw ? (JSON.parse(raw) as ControlTowerDispatchOutcome[]) : null;
  } catch {
    return null;
  }
}

function saveOutcomes(projectId: string, outcomes: ControlTowerDispatchOutcome[]) {
  try {
    sessionStorage.setItem(outcomesKey(projectId), JSON.stringify(outcomes));
  } catch {
    // Persisting is a convenience only.
  }
}

function outcomeKind(result: string) {
  if (result === 'QUEUED') return 'ok';
  if (result === 'NOT_ON_BASE_BRANCH') return 'changes';
  return 'neutral';
}

/** Workflows the spec queue may run for this project without asking for a prompt, as the Add-to-queue dialog offers them. */
function useDispatchWorkflows(): { workflows: WorkflowDefinition[]; failed: boolean } {
  const project = useSelectedProject();
  const workflows = useQuery({
    queryKey: queryKeys.workflows,
    queryFn: ({ signal }) => listWorkflows(signal),
  });
  const groups = useQuery({
    queryKey: queryKeys.workflowGroups,
    queryFn: ({ signal }) => listWorkflowGroups(signal),
  });
  if (!workflows.data || !groups.data) {
    return { workflows: [], failed: workflows.isError || groups.isError };
  }
  return {
    workflows: workflowsForProject(workflows.data, groups.data, project.name).filter(
      (workflow) => !workflow.promptRequired,
    ),
    failed: false,
  };
}

/** The opt-in dispatch of the ready specs to the project's spec queue, and its outcome. */
export function DispatchPanel({ projectId, ready, specs }: Props) {
  const { t } = useTranslation('controltower');
  const canWrite = useWriteAccess();
  const { workflows, failed } = useDispatchWorkflows();
  const [workflowChoice, setWorkflowChoice] = useState<string | null>(null);
  const workflowId =
    workflowChoice ??
    workflows.find((w) => w.id === PREFERRED_WORKFLOW_ID)?.id ??
    workflows[0]?.id ??
    '';
  const [outcomes, setOutcomes] = useState(() => loadOutcomes(projectId));
  const { confirm, dialog } = useConfirmDialog();
  const dispatch = useProjectMutation(projectId, (workflow: string) =>
    dispatchControlTowerSpecs(projectId, workflow),
  );
  const titles = new Map<string, string>([
    ...(specs ?? []).map((s) => [s.id, s.title] as const),
    ...ready.map((c) => [c.specId, c.title] as const),
  ]);
  let disabledReason: string | null = null;
  if (!ready.length) disabledReason = t('queue.disabledNothingReady');
  else if (failed) disabledReason = t('queue.workflowsFailed');
  else if (!workflowId) disabledReason = t('queue.disabledNoWorkflow');

  const askDispatch = () =>
    confirm({
      title: t('queue.confirmTitle'),
      message: t('queue.confirmMessage', { count: ready.length }),
      details: (
        <ul>
          {ready.map((c) => (
            <li key={c.specId}>{c.title}</li>
          ))}
        </ul>
      ),
      confirmLabel: t('queue.dispatch'),
      cancelLabel: t('cancel'),
      busyLabel: t('queue.dispatching'),
      tone: 'primary',
      onConfirm: async () => {
        // The last outcome stays until the next dispatch completes, so a refetch never clears it.
        await dispatch.mutateAsync(workflowId).then(
          (result) => {
            saveOutcomes(projectId, result);
            setOutcomes(result);
          },
          () => undefined,
        );
      },
    });

  return (
    <Panel>
      <PanelHeader>
        <PanelTitle>{t('queue.dispatchTitle')}</PanelTitle>
      </PanelHeader>
      <PanelBody>
        <StatusMessage>{t('queue.hint')}</StatusMessage>
        {canWrite && (
          <>
            <SelectField
              label={t('queue.workflow')}
              value={workflowId}
              onChange={setWorkflowChoice}
              options={workflows.map((w) => ({ value: w.id, label: w.name }))}
            />
            <ActionRow>
              <Button
                variant="primary"
                disabled={dispatch.isPending || disabledReason !== null}
                aria-describedby="queue-dispatch-reason"
                onClick={askDispatch}
              >
                {t('queue.dispatch')}
              </Button>
            </ActionRow>
            {disabledReason && (
              <StatusMessage id="queue-dispatch-reason">{disabledReason}</StatusMessage>
            )}
          </>
        )}
        {dispatch.isError && (
          <StatusMessage variant="error" role="alert">
            {dispatch.error.message}
          </StatusMessage>
        )}
        {outcomes && (
          <div role="status">
            <ul>
              {outcomes.map((o) => (
                <li key={o.specId}>
                  <Link to={specPath(o.specId)}>{titles.get(o.specId) ?? o.specId}</Link>{' '}
                  <StatusChip
                    label={t(`queue.result.${o.result}`, { defaultValue: o.result })}
                    kind={outcomeKind(o.result)}
                  />
                  {o.message && <small> {o.message}</small>}
                </li>
              ))}
            </ul>
            <Link className={buttonClass({ variant: 'secondary' })} to={SPEC_QUEUE_PATH}>
              {t('queue.openSpecQueue')}
            </Link>
          </div>
        )}
      </PanelBody>
      {dialog}
    </Panel>
  );
}
