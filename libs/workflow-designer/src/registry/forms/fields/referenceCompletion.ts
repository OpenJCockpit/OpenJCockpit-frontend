import {
  canReach,
  forwardAdjacency,
  getNodeType,
  VARS_ROOT,
  type Adjacency,
} from '@openjcockpit/workflow-designer-core';
import { isWorkflowNode, type AppNode } from '@openjcockpit/workflow-designer-core';
import type { Edge } from '@xyflow/react';
import type { OutputField, Variable } from '@openjcockpit/workflow-designer-core';

export const MAX_COMPLETIONS = 50;

export interface CompletionContext {
  nodeId: string;
  nodes: Array<{ id: string; type: string; label?: string; outputPaths: OutputField[] | 'any' }>;
  adjacency: Adjacency; // node id -> successor ids
  forward: Adjacency; // the same without back edges, to mark "previous iteration"
  variables: Array<{ name: string; type: string }>;
}

export interface Completion {
  insert: string; // replaces the query, e.g. 'jev1.urgency.choice' or 'jev1.'
  label: string;
  detail?: string;
  kind: 'node' | 'path' | 'variable';
  complete: boolean; // a full reference, so close it with }}
  backward?: boolean;
}

/** Builds the context for `nodeId` from store state. Adjacency ignores self-loops and edges to missing nodes, like the validator. */
export function buildCompletionContext(
  state: { nodes: AppNode[]; edges: Edge[]; variables: Variable[] },
  nodeId: string,
): CompletionContext {
  const workflowNodes = state.nodes.filter(isWorkflowNode); // notes and groups are not part of the graph
  const ids = new Set(workflowNodes.map((n) => n.id));
  const adjacency: Adjacency = new Map();
  for (const e of state.edges) {
    if (e.source === e.target || !ids.has(e.source) || !ids.has(e.target)) continue;
    const list = adjacency.get(e.source);
    if (list) list.push(e.target);
    else adjacency.set(e.source, [e.target]);
  }
  const inputIds = workflowNodes.filter((n) => n.type === 'input').map((n) => n.id);
  return {
    nodeId,
    nodes: workflowNodes.map((n) => {
      const def = getNodeType(n.type ?? '');
      const parsed = def?.configSchema.safeParse(n.data.config);
      // Unknown types and invalid configs accept any path, as in the validator.
      const outputPaths = def && parsed?.success ? def.outputPaths(parsed.data) : 'any';
      return { id: n.id, type: n.type ?? '', label: n.data.label, outputPaths };
    }),
    adjacency,
    forward: forwardAdjacency(adjacency, inputIds, [...ids]),
    variables: state.variables.map((v) => ({ name: v.name, type: v.type })),
  };
}

/** The unclosed `{{` before `caret`, or undefined when the caret is not inside one. `start` skips leading spaces. */
export function referenceQueryAt(
  text: string,
  caret: number,
): { start: number; query: string } | undefined {
  const open = caret >= 2 ? text.lastIndexOf('{{', caret - 2) : -1;
  if (open === -1) return undefined;
  if (open > 0 && text[open - 1] === '\\') return undefined;
  const body = text.slice(open + 2, caret);
  if (body.includes('}')) return undefined; // already closed, or the caret is inside the closing braces
  const start = open + 2 + (body.length - body.trimStart().length);
  return { start, query: text.slice(start, caret) };
}

const QUERY = /^(\$?[A-Za-z0-9_]*)?(\.[A-Za-z0-9_]*)*$/;

/** Prefix matches first, then substring matches, each in input order. Case-insensitive. */
function rank<T>(items: T[], text: (t: T) => string, needle: string): T[] {
  const n = needle.toLowerCase();
  if (n === '') return items;
  const prefix: T[] = [];
  const inside: T[] = [];
  for (const item of items) {
    const t = text(item).toLowerCase();
    if (t.startsWith(n)) prefix.push(item);
    else if (t.includes(n)) inside.push(item);
  }
  return [...prefix, ...inside];
}

export function complete(query: string, ctx: CompletionContext): Completion[] {
  if (!QUERY.test(query)) return [];
  const segments = query.split('.');
  const partial = segments.pop() as string;
  const upstream = (id: string) => id !== ctx.nodeId && canReach(ctx.adjacency, id, ctx.nodeId);
  const backward = (id: string) =>
    canReach(ctx.adjacency, ctx.nodeId, id) && !canReach(ctx.forward, id, ctx.nodeId);
  const previous = (id: string) => (backward(id) ? ' · previous iteration' : '');
  let out: Completion[] = [];

  if (segments.length === 0) {
    const roots = ctx.nodes.filter(
      (n) => upstream(n.id) && !(Array.isArray(n.outputPaths) && n.outputPaths.length === 0),
    );
    const items: Completion[] = roots.map((n) => ({
      insert: `${n.id}.`,
      label: n.id,
      detail: `${n.type}${n.label ? ` · ${n.label}` : ''}${previous(n.id)}`,
      kind: 'node',
      complete: false,
      ...(backward(n.id) ? { backward: true } : {}),
    }));
    items.push({
      insert: `${VARS_ROOT}.`,
      label: VARS_ROOT,
      detail: `${ctx.variables.length} ${ctx.variables.length === 1 ? 'variable' : 'variables'}`,
      kind: 'variable',
      complete: false,
    });
    out = rank(items, (c) => c.label, partial);
  } else if (segments[0] === VARS_ROOT) {
    if (segments.length === 1) {
      out = rank(ctx.variables, (v) => v.name, partial).map((v) => ({
        insert: `${VARS_ROOT}.${v.name}`,
        label: v.name,
        detail: v.type,
        kind: 'variable',
        complete: true,
      }));
    }
  } else {
    const [root = '', ...deeper] = segments;
    const node = ctx.nodes.find((n) => n.id === root);
    if (node && upstream(root) && node.outputPaths !== 'any') {
      const outputPaths = node.outputPaths;
      const next = new Map<string, boolean>(); // segment -> is a leaf
      for (const field of outputPaths) {
        const parts = field.path.split('.');
        if (parts.length <= deeper.length || !deeper.every((s, i) => parts[i] === s)) continue;
        const seg = parts[deeper.length]!;
        next.set(seg, (next.get(seg) ?? false) || parts.length === deeper.length + 1);
      }
      out = rank([...next], ([seg]) => seg, partial).map(([seg, leaf]) => ({
        insert: [root, ...deeper, seg].join('.') + (leaf ? '' : '.'),
        label: seg,
        detail: leaf
          ? outputPaths.find((f) => f.path === [...deeper, seg].join('.'))?.type
          : 'more…',
        kind: 'path' as const,
        complete: leaf,
        ...(backward(root) ? { backward: true } : {}),
      }));
    }
  }
  return out.slice(0, MAX_COMPLETIONS);
}

/** Replaces the query (and any identifier characters the caret sits inside) with the completion. */
export function applyCompletion(
  text: string,
  caret: number,
  start: number,
  c: Completion,
): { text: string; caret: number } {
  const rest = text.slice(caret);
  const word = rest.length - rest.replace(/^\w+/, '').length; // the identifier characters the caret sits inside
  const before = text.slice(0, start);
  const after = text.slice(caret + word);
  if (!c.complete) return { text: before + c.insert + after, caret: start + c.insert.length };
  const closed = /^\s*\}\}/.exec(after)?.[0].length;
  if (closed !== undefined) {
    return { text: before + c.insert + after, caret: start + c.insert.length + closed };
  }
  return { text: `${before}${c.insert}}}${after}`, caret: start + c.insert.length + 2 };
}
