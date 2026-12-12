import type { AgentEvent } from '@openjcockpit/api';

/** Run-time state of one graph node, as the run detail reports it (`nodeStates`). */
export interface NodeRunState {
  status: string;
  iteration: number;
}

export type NodeStates = Record<string, NodeRunState>;

export interface RunGraphNode {
  id: string;
  type: string;
  label: string;
  /** PENDING when the run has no event for the node yet. */
  status: string;
  iteration: number;
  /** Where the node leads to; `loop` marks an edge that closes a loop. */
  next: { id: string; loop: boolean }[];
}

interface RawEdge {
  source: string;
  target: string;
}

function records(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value)
    ? value.filter((v): v is Record<string, unknown> => typeof v === 'object' && v !== null)
    : [];
}

function nodeRef(value: unknown): string {
  return typeof value === 'object' && value !== null
    ? String((value as Record<string, unknown>).node)
    : '';
}

/**
 * Lays the run's graph out in layers left to right: a node sits one layer after the latest node that feeds it,
 * following only forward edges. An edge that returns to a node still on the current depth-first path (found from
 * the input node, in stored order, the same rule the backend uses) is a loop edge and never pushes a node
 * further right, so loops do not stretch the picture. Pure, no I/O.
 */
export function buildGraphRun(
  graph: Record<string, unknown> | undefined,
  nodeStates: NodeStates | undefined,
): RunGraphNode[][] {
  const nodes = records(graph?.nodes);
  const edges: RawEdge[] = records(graph?.edges).map((e) => ({
    source: nodeRef(e.source),
    target: nodeRef(e.target),
  }));
  const ids = nodes.map((n) => String(n.id));
  const outgoing = new Map<string, RawEdge[]>();
  for (const edge of edges) {
    outgoing.set(edge.source, [...(outgoing.get(edge.source) ?? []), edge]);
  }

  const back = new Set<RawEdge>();
  const onPath = new Set<string>();
  const done = new Set<string>();
  const walk = (id: string) => {
    onPath.add(id);
    for (const edge of outgoing.get(id) ?? []) {
      if (onPath.has(edge.target)) back.add(edge);
      else if (!done.has(edge.target)) walk(edge.target);
    }
    onPath.delete(id);
    done.add(id);
  };
  const input = nodes.find((n) => n.type === 'input');
  if (input) walk(String(input.id));

  const layerOf = new Map<string, number>(ids.map((id) => [id, 0]));
  // Longest path over forward edges; bounded passes so a malformed graph cannot spin.
  for (let pass = 0; pass < ids.length; pass++) {
    let changed = false;
    for (const edge of edges) {
      if (back.has(edge) || !layerOf.has(edge.target) || !layerOf.has(edge.source)) continue;
      const wanted = layerOf.get(edge.source)! + 1;
      if (wanted > layerOf.get(edge.target)!) {
        layerOf.set(edge.target, wanted);
        changed = true;
      }
    }
    if (!changed) break;
  }

  const layers: RunGraphNode[][] = [];
  for (const node of nodes) {
    const id = String(node.id);
    const state = nodeStates?.[id];
    const layer = layerOf.get(id)!;
    (layers[layer] ??= []).push({
      id,
      type: String(node.type),
      label: typeof node.label === 'string' && node.label !== '' ? node.label : id,
      status: state?.status ?? 'PENDING',
      iteration: state?.iteration ?? 0,
      next: (outgoing.get(id) ?? []).map((e) => ({ id: e.target, loop: back.has(e) })),
    });
  }
  return layers.filter(Boolean);
}

export interface EventGroup {
  /** `nodeId#iteration`, or `run` for events that belong to no node (orbs, definition failures). */
  key: string;
  nodeId: string | null;
  iteration: number | null;
  events: AgentEvent[];
}

/** Groups a graph run's events by node and iteration, in order of first appearance. */
export function groupEventsByNode(events: AgentEvent[]): EventGroup[] {
  const groups = new Map<string, EventGroup>();
  for (const event of events) {
    const nodeId = event.nodeId ?? null;
    const iteration = event.iteration ?? null;
    const key = nodeId === null ? 'run' : `${nodeId}#${iteration ?? 1}`;
    const group = groups.get(key) ?? { key, nodeId, iteration, events: [] };
    group.events.push(event);
    groups.set(key, group);
  }
  return [...groups.values()];
}
