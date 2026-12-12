import type { TFunction } from '@openjcockpit/i18n';
import { referenceLabel } from './referenceLabel';
import type {
  AgentCard,
  AgentDefinition,
  AgentEvent,
  OrbCard,
  SequencerNode,
  StatusKind,
} from '../types/types';
import type { GraphAgentNode } from './graphAgents';
import type { WorkflowDefinition } from './workflowTypes';

// Single source of truth for run-status -> kind/label/terminal-classification,
// replacing two previously-divergent copies (WorkflowExecution.tsx's
// runStatusKind/runStatusLabel/TERMINAL_STATUSES and WorkflowOverview.tsx's
// statusKindFor). WorkflowExecution.tsx's mapping is canonical here.
//
// 'RUN_STATE_LOST' and 'NOT_FOUND' are retained as terminal deliberately: they
// are what an OLDER backend (pre-dating the workflow-execution-history
// feature) returns for an unknown run id, so a newer dashboard paired with it
// still terminates instead of polling "waiting" forever.
//
// 'COMPLETED_WITH_FAILURES' (graph runs: a branch failed, another reached the output) is terminal and
// shown as needing attention, like a failure.
//
// 'TIMED_OUT' and 'BLOCKED' (workflow-trigger-workflow-orb: a parent that gave
// up waiting on, or was refused starting, a child workflow) are also terminal
// — such a run will never progress further. 'AWAITING_CHILD_WORKFLOW' is
// explicitly NOT terminal — a parent parked waiting on a child must keep
// polling.
export enum TerminalRunStatus {
  COMPLETED = 'COMPLETED',
  COMPLETED_WITH_FAILURES = 'COMPLETED_WITH_FAILURES',
  FAILED = 'FAILED',
  CANCELLED = 'CANCELLED',
  DENIED = 'DENIED',
  RUN_STATE_LOST = 'RUN_STATE_LOST',
  NOT_FOUND = 'NOT_FOUND',
  TIMED_OUT = 'TIMED_OUT',
  BLOCKED = 'BLOCKED',
}

export function isTerminalRunStatus(status: string): boolean {
  return (Object.values(TerminalRunStatus) as string[]).includes(status);
}

export function runStatusKind(status: string): StatusKind {
  switch (status) {
    case 'COMPLETED':
      return 'ok';
    case 'COMPLETED_WITH_FAILURES':
    case 'FAILED':
    case 'CANCELLED':
    case 'DENIED':
    case 'RUN_STATE_LOST':
    case 'NOT_FOUND':
    case 'TIMED_OUT':
    case 'BLOCKED':
      return 'changes';
    case 'AWAITING_APPROVAL':
    case 'AWAITING_CHILD_WORKFLOW':
      return 'waiting';
    case 'RUNNING':
      return 'active';
    default:
      return 'waiting';
  }
}

// The status is an API enum and stays the identifier; only its presentation is translated.
// Statuses without a label are shown as received.
export function runStatusLabel(status: string, t: TFunction<'api'>): string {
  return t(`runStatus.${status}`, { defaultValue: status });
}

// Renders the translated "n/a" (matching this codebase's existing "n/a" placeholder convention
// for missing optional values) when the run is still in progress. Never derives
// a fake elapsed time from `now` for a still-running execution — a running
// execution's duration must never look like a completed duration.
export function formatRunDuration(
  startedAt: string | Date,
  completedAt: string | Date | null | undefined,
  t: TFunction<'api'>,
): string {
  if (completedAt === null || completedAt === undefined) return t('notAvailable');
  const start = new Date(startedAt).getTime();
  const end = new Date(completedAt).getTime();
  const totalMs = Math.max(0, end - start);
  const totalSeconds = Math.floor(totalMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

/** One card per agent reference, in the order given (the graph's agent nodes in execution order). */
export function buildAgentCards(
  agentRefs: string[],
  definitions: AgentDefinition[],
  latestEvents: Record<string, AgentEvent>,
  t: TFunction<'api'>,
): AgentCard[] {
  return agentRefs.map((id) => {
    const definition = definitions.find((d) => d.id === id);
    const event = latestEvents[id];
    // STOPPING: the run was stopped (or the agent's runtime shuts down) but the agent is still finishing
    // its current step; it stays active until a CANCELLED/FAILED event says it has really ended.
    const isStopping = event?.status === 'STOPPING';
    const isActive = event?.status === 'RUNNING' || isStopping;
    const isStopped = event?.status === 'CANCELLED';
    const isDone = Boolean(event) && !isActive;
    return {
      kind: 'agent',
      id,
      name: definition?.name ?? referenceLabel(id, t),
      description: definition?.description ?? '',
      status: isStopping
        ? t('agentCard.stopping')
        : isActive
          ? t('agentCard.active')
          : isStopped
            ? t('agentCard.stopped')
            : isDone
              ? t('agentCard.done')
              : t('agentCard.waiting'),
      statusKind: isActive ? 'active' : isStopped ? 'changes' : isDone ? 'done' : 'waiting',
    };
  });
}

export function buildSequencerNodes(
  workflow: WorkflowDefinition | null,
  agentCards: AgentCard[],
  agentNodes: GraphAgentNode[],
  runEvents: AgentEvent[],
  runStatus: string | null,
  workflowNameById: Map<string, string>,
  t: TFunction<'api'>,
): SequencerNode[] {
  if (!workflow || !workflow.workflowOrbs || workflow.workflowOrbs.length === 0) {
    return agentCards;
  }
  const orbs = workflow.workflowOrbs;
  const orbEvents = runEvents.filter((e) => e.agentId === 'workflow-orb');
  const consumed = new Set<number>();
  const matches = new Map<number, { event: AgentEvent; kind: 'started' | 'failed' | 'refused' }>();

  orbs.forEach((orb, i) => {
    const name = workflowNameById.get(orb.workflowId) ?? orb.workflowId;
    const startedTitle = `Started child workflow ${name} (${orb.mode})`;
    const failedPrefix = `Child workflow ${orb.workflowId} did not start:`;
    for (let j = 0; j < orbEvents.length; j++) {
      if (consumed.has(j)) continue;
      const e = orbEvents[j]!;
      if (e.title === startedTitle && e.evidenceRef.startsWith('run://')) {
        consumed.add(j);
        matches.set(i, { event: e, kind: 'started' });
        break;
      }
      if (e.title.startsWith(failedPrefix)) {
        consumed.add(j);
        matches.set(i, { event: e, kind: 'failed' });
        break;
      }
    }
  });

  orbs.forEach((orb, i) => {
    if (matches.has(i)) return;
    for (let j = 0; j < orbEvents.length; j++) {
      if (consumed.has(j)) continue;
      const e = orbEvents[j]!;
      if (e.title.startsWith('Workflow orb refused: ')) {
        consumed.add(j);
        matches.set(i, { event: e, kind: 'refused' });
        break;
      }
    }
  });

  const orbCards: (OrbCard & { placementNodeId?: string | null })[] = orbs.map((orb, i) => {
    const referencedWorkflowName = workflowNameById.get(orb.workflowId) ?? orb.workflowId;
    const match = matches.get(i);
    let status = t('agentCard.waiting');
    let statusKind: StatusKind = 'waiting';
    let childRunId: string | undefined;
    if (match?.kind === 'failed' || match?.kind === 'refused') {
      status = t('agentCard.blocked');
      statusKind = 'changes';
    } else if (match?.kind === 'started') {
      childRunId = match.event.evidenceRef.slice('run://'.length);
      if (orb.mode === 'SEQUENTIAL' && runStatus === 'AWAITING_CHILD_WORKFLOW') {
        status = t('agentCard.running');
        statusKind = 'active';
      } else {
        status = t('agentCard.done');
        statusKind = 'done';
      }
    }
    return {
      kind: 'orb',
      id: `orb:${i}`,
      referencedWorkflowId: orb.workflowId,
      referencedWorkflowName,
      mode: orb.mode,
      status,
      statusKind,
      childRunId,
      placementNodeId: orb.placementNodeId,
    };
  });

  const agentRefByNodeId = new Map(agentNodes.map((n) => [n.nodeId, n.agentRef]));
  // An orb without a placementNodeId is unanchored and renders first. One whose node is gone from the
  // graph is an "orphaned anchor": the graph save re-anchors orbs, so this only happens after a direct
  // file edit or an import that kept the violation as a warning. Rendering it first would hide the
  // problem, so it goes last with a visible indicator on its status text.
  const unanchoredOrbs = orbCards.filter((o) => !o.placementNodeId);
  const orphanedOrbs = orbCards
    .filter((o) => o.placementNodeId && !agentRefByNodeId.has(o.placementNodeId))
    .map((o) => ({ ...o, status: t('agentCard.orphanedAnchor', { status: o.status }) }));
  const anchoredOrbs = new Map<string, OrbCard[]>();
  for (const o of orbCards) {
    const agentRef = o.placementNodeId ? agentRefByNodeId.get(o.placementNodeId) : undefined;
    if (agentRef !== undefined) {
      anchoredOrbs.set(agentRef, [...(anchoredOrbs.get(agentRef) ?? []), o]);
    }
  }
  return [
    ...unanchoredOrbs,
    ...agentCards.flatMap((card) => [card, ...(anchoredOrbs.get(card.id) ?? [])]),
    ...orphanedOrbs,
  ];
}
