import {
  isAnnotationNode,
  isWorkflowNode,
  type AnnotationNodeData,
  type AppNode,
  type WorkflowNodeData,
} from '@openjcockpit/workflow-designer-core';
import { absolutePosition } from '@openjcockpit/workflow-designer-core';
import { getNodeType, parseReferences, VARS_ROOT } from '@openjcockpit/workflow-designer-core';
import type { GraphFragment, WorkflowStore } from './types';

export const selectNodes = (s: WorkflowStore) => s.nodes;
export const selectEdges = (s: WorkflowStore) => s.edges;
export const selectViewport = (s: WorkflowStore) => s.viewport;
export const selectIssues = (s: WorkflowStore) => s.issues;
export const selectDirty = (s: WorkflowStore) => s.dirty;

/** Fresh object each call: use with shallow equality. */
export const selectWorkflowMeta = (s: WorkflowStore) => ({
  id: s.id,
  name: s.name,
  description: s.description,
});

export const selectNodeById =
  (id: string) =>
  (s: WorkflowStore): AppNode | undefined =>
    s.nodes.find((n) => n.id === id);

export function selectSelectedNodeId(s: WorkflowStore): string | undefined {
  const selected = s.nodes.filter((n) => n.selected);
  return selected.length === 1 ? selected[0]!.id : undefined;
}

/** Fresh object each call: use with shallow equality. */
export function selectIssueCounts(s: WorkflowStore): { errors: number; warnings: number } {
  let errors = 0;
  let warnings = 0;
  for (const i of s.issues) {
    if (i.level === 'error') errors++;
    else warnings++;
  }
  return { errors, warnings };
}

export const selectHasErrors = (s: WorkflowStore) => s.issues.some((i) => i.level === 'error');

export const selectNodeData =
  (id: string) =>
  (s: WorkflowStore): WorkflowNodeData | undefined => {
    const node = s.nodes.find((n) => n.id === id);
    return node && isWorkflowNode(node) ? node.data : undefined;
  };

/** The annotation data of a note or group, or undefined for anything else. */
export const selectAnnotationData =
  (id: string) =>
  (s: WorkflowStore): AnnotationNodeData | undefined => {
    const node = s.nodes.find((n) => n.id === id);
    return node && isAnnotationNode(node) ? node.data : undefined;
  };

export const selectNodeType =
  (id: string) =>
  (s: WorkflowStore): string | undefined =>
    s.nodes.find((n) => n.id === id)?.type;

export const selectSelectedCount = (s: WorkflowStore) => s.nodes.filter((n) => n.selected).length;

/** Selected nodes and the edges between them. Fresh object each call. */
export function selectSelectedFragment(s: WorkflowStore): GraphFragment {
  // Groups are not copied: a copy of a group's members lands as free nodes. Positions are absolute.
  const nodes = s.nodes.filter(
    (n) => n.selected && !(isAnnotationNode(n) && n.data.annotation.kind === 'group'),
  );
  const ids = new Set(nodes.map((n) => n.id));
  return {
    nodes: nodes.map((n) => ({
      id: n.id,
      type: n.type ?? '',
      position: absolutePosition(n, s.nodes),
      data: n.data,
      ...(isAnnotationNode(n) && { width: n.width, height: n.height }),
    })),
    edges: s.edges
      .filter((e) => ids.has(e.source) && ids.has(e.target))
      .map((e) => ({
        source: e.source,
        sourceHandle: e.sourceHandle,
        target: e.target,
        targetHandle: e.targetHandle,
        ...(typeof e.label === 'string' ? { label: e.label } : {}),
      })),
  };
}

export interface VariableUse {
  nodeId: string;
  path: string;
}

const usageCache = new WeakMap<AppNode[], Map<string, VariableUse[]>>();

/**
 * Where each variable is referenced, from the same templated fields the validator scans. Undeclared
 * names are included, so a reference left behind by a delete still shows. Memoised on `nodes`.
 */
export function selectVariableUsage(s: Pick<WorkflowStore, 'nodes'>): Map<string, VariableUse[]> {
  const cached = usageCache.get(s.nodes);
  if (cached) return cached;
  const usage = new Map<string, VariableUse[]>();
  for (const node of s.nodes) {
    if (!isWorkflowNode(node)) continue;
    const def = getNodeType(node.type ?? '');
    if (!def) continue;
    const parsed = def.configSchema.safeParse(node.data.config);
    if (!parsed.success) continue;
    for (const field of def.templatedFields(parsed.data)) {
      for (const ref of parseReferences(field.value).refs) {
        if (ref.root !== VARS_ROOT || ref.segments.length === 0) continue;
        const list = usage.get(ref.segments[0]!) ?? [];
        usage.set(ref.segments[0]!, list);
        // One entry per field, however many times it mentions the variable.
        if (!list.some((u) => u.nodeId === node.id && u.path === field.path)) {
          list.push({ nodeId: node.id, path: field.path });
        }
      }
    }
  }
  usageCache.set(s.nodes, usage);
  return usage;
}

/** Equal when only positions or selection differ, so dragging does not rebuild what depends on node content. */
export const sameGraphNodes = (a: AppNode[], b: AppNode[]) =>
  a === b ||
  (a.length === b.length &&
    a.every((n, i) => n.id === b[i]!.id && n.type === b[i]!.type && n.data === b[i]!.data));
