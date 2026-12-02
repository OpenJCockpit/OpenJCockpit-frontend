import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import {
  getControlTowerGraph,
  getControlTowerInterview,
  getControlTowerQueueProposal,
  listControlTowerInterviews,
  listControlTowerSpecTemplates,
  listControlTowerSpecs,
  listControlTowerTemplates,
  queryKeys,
} from '@openjcockpit/api';
import type {
  ControlTowerGraph,
  ControlTowerInterview,
  ControlTowerQueueCandidate,
  ControlTowerSpec,
  ControlTowerSpecTemplate,
  ControlTowerTemplate,
} from '@openjcockpit/api';

export function useTemplates(): UseQueryResult<ControlTowerTemplate[]> {
  return useQuery({
    queryKey: queryKeys.controlTowerTemplates,
    queryFn: ({ signal }) => listControlTowerTemplates(signal),
  });
}

export function useSpecTemplates(): UseQueryResult<ControlTowerSpecTemplate[]> {
  return useQuery({
    queryKey: queryKeys.controlTowerSpecTemplates,
    queryFn: ({ signal }) => listControlTowerSpecTemplates(signal),
  });
}

/** How often an interview is read again while an assistant run assesses an answer or generates its specs. */
export const ASSISTANT_POLL_MS = 3_000;

/** Waiting for an assistant run: reading the interview again picks up the run's result. */
function isAssistantPending(interview: Pick<ControlTowerInterview, 'status'>): boolean {
  return interview.status === 'ASSESSING' || interview.status === 'GENERATING';
}

/** A finished assessment or generation may have changed the specs: refresh what depends on them. */
function useRefreshAfterRun(
  projectId: string,
): (
  before: readonly ControlTowerInterview[] | undefined,
  after: readonly ControlTowerInterview[],
) => void {
  const client = useQueryClient();
  return (before, after) => {
    const finished = after.some(
      (interview) =>
        !isAssistantPending(interview) &&
        before?.some((old) => old.id === interview.id && isAssistantPending(old)),
    );
    if (!finished) return;
    for (const queryKey of [
      queryKeys.controlTowerSpecs(projectId),
      queryKeys.controlTowerGraph(projectId),
      queryKeys.controlTowerQueue(projectId),
    ]) {
      void client.invalidateQueries({ queryKey });
    }
  };
}

export function useInterviews(projectId: string): UseQueryResult<ControlTowerInterview[]> {
  const client = useQueryClient();
  const refreshAfterRun = useRefreshAfterRun(projectId);
  const queryKey = queryKeys.controlTowerInterviews(projectId);
  return useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      const interviews = await listControlTowerInterviews(projectId, signal);
      refreshAfterRun(client.getQueryData<ControlTowerInterview[]>(queryKey), interviews);
      return interviews;
    },
    refetchInterval: (query) =>
      query.state.data?.some(isAssistantPending) ? ASSISTANT_POLL_MS : false,
  });
}

export function useInterview(
  projectId: string,
  interviewId: string,
): UseQueryResult<ControlTowerInterview> {
  const client = useQueryClient();
  const refreshAfterRun = useRefreshAfterRun(projectId);
  const queryKey = queryKeys.controlTowerInterview(projectId, interviewId);
  return useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      const interview = await getControlTowerInterview(projectId, interviewId, signal);
      const before = client.getQueryData<ControlTowerInterview>(queryKey);
      refreshAfterRun(before ? [before] : undefined, [interview]);
      return interview;
    },
    refetchInterval: (query) =>
      query.state.data && isAssistantPending(query.state.data) ? ASSISTANT_POLL_MS : false,
  });
}

export function useSpecs(projectId: string): UseQueryResult<ControlTowerSpec[]> {
  return useQuery({
    queryKey: queryKeys.controlTowerSpecs(projectId),
    queryFn: ({ signal }) => listControlTowerSpecs(projectId, signal),
  });
}

export function useGraph(projectId: string): UseQueryResult<ControlTowerGraph> {
  return useQuery({
    queryKey: queryKeys.controlTowerGraph(projectId),
    queryFn: ({ signal }) => getControlTowerGraph(projectId, signal),
  });
}

export function useQueueProposal(
  projectId: string | null,
): UseQueryResult<ControlTowerQueueCandidate[]> {
  return useQuery({
    queryKey: queryKeys.controlTowerQueue(projectId),
    queryFn: ({ signal }) => getControlTowerQueueProposal(projectId as string, signal),
    enabled: projectId !== null,
  });
}

function useControlTowerMutation<TData, TVariables>(
  scopeKey: readonly string[],
  mutationFn: (variables: TVariables) => Promise<TData>,
): UseMutationResult<TData, Error, TVariables> {
  const client = useQueryClient();
  return useMutation({
    // Not passed on as is: the library adds a second argument, which request functions with optional parameters would take.
    mutationFn: (variables: TVariables) => mutationFn(variables),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: scopeKey });
    },
  });
}

/** A mutation that refreshes everything of one project afterwards: an approval changes the specs, the graph and the queue. */
export function useProjectMutation<TData, TVariables>(
  projectId: string,
  mutationFn: (variables: TVariables) => Promise<TData>,
): UseMutationResult<TData, Error, TVariables> {
  return useControlTowerMutation(['controltower', projectId], mutationFn);
}

/** A mutation on data that is not tied to a project (templates). Refreshes all ControlTower queries. */
export function useGlobalMutation<TData, TVariables>(
  mutationFn: (variables: TVariables) => Promise<TData>,
): UseMutationResult<TData, Error, TVariables> {
  return useControlTowerMutation(['controltower'], mutationFn);
}

export interface ControlTowerCounts {
  drafts: number;
  approved: number;
  dispatched: number;
  done: number;
  /** Specs the queue proposes for dispatch. */
  ready: number;
  interviews: number;
  /** Interviews still being answered. */
  activeInterviews: number;
  /** Finished interviews whose specs are not generated yet. */
  completeInterviews: number;
  templates: number;
}

/** Counts for badges and the overview. Each field is `undefined` until its query has loaded. Reuses the page queries, so it adds no requests. */
export function useControlTowerCounts(projectId: string): {
  [K in keyof ControlTowerCounts]: ControlTowerCounts[K] | undefined;
} {
  const specs = useSpecs(projectId).data;
  const ready = useQueueProposal(projectId).data;
  const interviews = useInterviews(projectId).data;
  const templates = useTemplates().data;
  const countStatus = (status: string) => specs?.filter((s) => s.status === status).length;
  return {
    drafts: countStatus('DRAFT'),
    approved: countStatus('APPROVED'),
    dispatched: countStatus('DISPATCHED'),
    done: countStatus('DONE'),
    ready: ready?.length,
    interviews: interviews?.length,
    activeInterviews: interviews?.filter((i) => i.status === 'ACTIVE' || isAssistantPending(i))
      .length,
    completeInterviews: interviews?.filter((i) => i.status === 'COMPLETE').length,
    templates: templates?.length,
  };
}
