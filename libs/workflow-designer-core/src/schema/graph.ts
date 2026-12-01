import type { WorkflowEdge } from './workflow';

export type Adjacency = Map<string, string[]>;

/** node id → successor ids */
export function buildAdjacency(edges: WorkflowEdge[]): Adjacency {
  const adj: Adjacency = new Map();
  for (const edge of edges) {
    const list = adj.get(edge.source.node);
    if (list) list.push(edge.target.node);
    else adj.set(edge.source.node, [edge.target.node]);
  }
  return adj;
}

/** Direct successors of a node; empty for a node with no outgoing edge. */
export const successors = (adj: Adjacency, id: string): string[] => adj.get(id) ?? [];

// Adjacency maps are treated as immutable once built, so results are cached per map.
const cache = new WeakMap<Adjacency, Map<string, Set<string>>>();

/** Everything reachable from `startId`. Excludes `startId` itself unless it is on a cycle. */
export function reachableFrom(adj: Adjacency, startId: string): Set<string> {
  let perGraph = cache.get(adj);
  if (!perGraph) {
    perGraph = new Map();
    cache.set(adj, perGraph);
  }
  const cached = perGraph.get(startId);
  if (cached) return cached;

  const visited = new Set<string>();
  const stack = [...successors(adj, startId)];
  while (stack.length > 0) {
    const id = stack.pop() as string;
    if (visited.has(id)) continue;
    visited.add(id);
    for (const next of successors(adj, id)) if (!visited.has(next)) stack.push(next);
  }
  perGraph.set(startId, visited);
  return visited;
}

export function canReach(adj: Adjacency, fromId: string, toId: string): boolean {
  return reachableFrom(adj, fromId).has(toId);
}

export function isInCycle(adj: Adjacency, nodeId: string): boolean {
  return reachableFrom(adj, nodeId).has(nodeId);
}

/**
 * Adjacency without back edges, found by depth-first search from `roots` (then from any node the
 * search hasn't reached, in `order`). What remains is acyclic: M reaches N in it exactly when M runs
 * before N within a single pass. Which edge of a cycle counts as the back edge depends on where the
 * search enters it, so roots should be the workflow's input nodes.
 */
export function forwardAdjacency(adj: Adjacency, roots: string[], order: string[]): Adjacency {
  const forward: Adjacency = new Map();
  const state = new Map<string, 'open' | 'done'>();
  for (const start of [...roots, ...order]) {
    if (state.has(start)) continue;
    state.set(start, 'open');
    const stack: Array<{ id: string; next: number }> = [{ id: start, next: 0 }];
    while (stack.length > 0) {
      const top = stack[stack.length - 1]!;
      const next = successors(adj, top.id);
      if (top.next >= next.length) {
        state.set(top.id, 'done');
        stack.pop();
        continue;
      }
      const to = next[top.next++]!;
      const seen = state.get(to);
      if (seen === 'open') continue; // back edge: dropped
      const list = forward.get(top.id);
      if (list) list.push(to);
      else forward.set(top.id, [to]);
      if (seen === undefined) {
        state.set(to, 'open');
        stack.push({ id: to, next: 0 });
      }
    }
  }
  return forward;
}
