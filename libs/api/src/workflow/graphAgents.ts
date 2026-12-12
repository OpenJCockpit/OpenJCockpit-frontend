import type { WorkflowGraph } from './workflowTypes';

/** An agent node of a workflow graph: the node id orbs anchor to, and the catalog reference it runs. */
export interface GraphAgentNode {
  nodeId: string;
  agentRef: string;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

/**
 * The agent nodes of a graph in execution order: edges decide the order, the stored node order breaks
 * ties and places nodes without edges. A node on a cycle keeps its stored position after the others.
 */
export function graphAgentNodes(graph: WorkflowGraph | null | undefined): GraphAgentNode[] {
  const nodes = Array.isArray(graph?.nodes) ? (graph.nodes as unknown[]) : [];
  const edges = Array.isArray(graph?.edges) ? (graph.edges as unknown[]) : [];

  const ids: string[] = [];
  const agents = new Map<string, string>();
  for (const raw of nodes) {
    const node = asRecord(raw);
    if (!node || typeof node.id !== 'string') continue;
    ids.push(node.id);
    const agentRef = asRecord(node.config)?.agentRef;
    if (node.type === 'agent' && typeof agentRef === 'string' && agentRef !== '') {
      agents.set(node.id, agentRef);
    }
  }

  const known = new Set(ids);
  const successors = new Map<string, string[]>();
  const indegree = new Map<string, number>(ids.map((id) => [id, 0]));
  for (const raw of edges) {
    const edge = asRecord(raw);
    const from = asRecord(edge?.source)?.node;
    const to = asRecord(edge?.target)?.node;
    if (typeof from !== 'string' || typeof to !== 'string' || !known.has(from) || !known.has(to)) {
      continue;
    }
    successors.set(from, [...(successors.get(from) ?? []), to]);
    indegree.set(to, (indegree.get(to) ?? 0) + 1);
  }

  const ordered: string[] = [];
  const placed = new Set<string>();
  const ready = ids.filter((id) => indegree.get(id) === 0);
  while (ready.length > 0) {
    // the earliest stored node first, so independent branches keep the designer's order
    ready.sort((a, b) => ids.indexOf(a) - ids.indexOf(b));
    const id = ready.shift()!;
    ordered.push(id);
    placed.add(id);
    for (const next of successors.get(id) ?? []) {
      const left = (indegree.get(next) ?? 0) - 1;
      indegree.set(next, left);
      if (left === 0) ready.push(next);
    }
  }
  for (const id of ids) if (!placed.has(id)) ordered.push(id);

  return ordered.flatMap((nodeId) => {
    const agentRef = agents.get(nodeId);
    return agentRef === undefined ? [] : [{ nodeId, agentRef }];
  });
}
