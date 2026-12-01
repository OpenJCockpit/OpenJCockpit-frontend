import type { Edge, Viewport } from '@xyflow/react';
import { ZodError } from 'zod';

import {
  absolutePosition,
  DEFAULT_GROUP_SIZE,
  DEFAULT_NOTE_SIZE,
  GROUP_TYPE,
  GROUP_Z_INDEX,
  isAnnotationNode,
  isGroupNode,
  isWorkflowNode,
  NOTE_TYPE,
  type AnnotationFlowNode,
  type AppNode,
  type WorkflowFlowNode,
} from './appNode';
import { formatPath } from './migrate';
import { DEFAULT_SOURCE_PORT, DEFAULT_TARGET_PORT, resolvePort } from './ids';
import {
  LATEST_SCHEMA_VERSION,
  WorkflowSchema,
  type Annotation,
  type GroupAnnotation,
  type Workflow,
  type WorkflowEdge,
  type WorkflowNode,
} from './workflow';

export interface EditorState {
  id: string;
  name: string;
  description?: string;
  settings: Workflow['settings'];
  variables: Workflow['variables'];
  /**
   * React Flow nodes: workflow nodes plus annotations (notes and groups). Groups come first, because a
   * parent must precede its children. Children of a group hold positions relative to it.
   */
  nodes: AppNode[];
  edges: Edge[]; // React Flow edges
  viewport?: Viewport;
}

export function fromDefinition(doc: Workflow): EditorState {
  const positions = doc.ui?.positions ?? {};
  const sizes = doc.ui?.sizes ?? {};
  const at = (id: string) => positions[id] ?? { x: 0, y: 0 };

  const groups = doc.annotations.filter((a): a is GroupAnnotation => a.kind === 'group');
  const groupIds = new Set(groups.map((g) => g.id));
  const known = new Set([
    ...doc.nodes.map((n) => n.id),
    ...doc.annotations.filter((a) => a.kind === 'note').map((a) => a.id),
  ]);
  // A node belongs to at most one group (the first that lists it); groups do not nest; unknown ids are dropped.
  const parentOf = new Map<string, string>();
  for (const g of groups) {
    for (const member of g.members) {
      if (known.has(member) && !groupIds.has(member) && !parentOf.has(member)) {
        parentOf.set(member, g.id);
      }
    }
  }
  const placed = (id: string) => {
    const parent = parentOf.get(id);
    const abs = at(id);
    if (parent === undefined) return { position: abs };
    const origin = at(parent);
    return { position: { x: abs.x - origin.x, y: abs.y - origin.y }, parentId: parent };
  };
  const sized = (id: string, fallback: { w: number; h: number }) => ({
    width: sizes[id]?.w ?? fallback.w,
    height: sizes[id]?.h ?? fallback.h,
  });

  const annotationNode = (a: Annotation): AnnotationFlowNode => {
    if (a.kind === 'group') {
      return {
        id: a.id,
        type: GROUP_TYPE,
        position: at(a.id),
        zIndex: GROUP_Z_INDEX,
        ...sized(a.id, DEFAULT_GROUP_SIZE),
        data: { annotation: { id: a.id, kind: 'group', title: a.title, color: a.color } },
      };
    }
    return {
      id: a.id,
      type: NOTE_TYPE,
      ...placed(a.id),
      ...sized(a.id, DEFAULT_NOTE_SIZE),
      data: { annotation: { id: a.id, kind: 'note', text: a.text, color: a.color } },
    };
  };

  const state: EditorState = {
    id: doc.id,
    name: doc.name,
    settings: doc.settings,
    variables: doc.variables,
    nodes: [
      ...groups.map(annotationNode),
      ...doc.nodes.map((n): WorkflowFlowNode => ({
        id: n.id,
        type: n.type,
        ...placed(n.id),
        data: { ...(n.label !== undefined && { label: n.label }), config: n.config, join: n.join },
      })),
      ...doc.annotations.filter((a) => a.kind === 'note').map(annotationNode),
    ],
    edges: doc.edges.map((e) => ({
      id: e.id,
      source: e.source.node,
      sourceHandle: resolvePort(e.source, 'out'),
      target: e.target.node,
      targetHandle: resolvePort(e.target, 'in'),
      ...(e.label !== undefined && { label: e.label }),
    })),
  };
  if (doc.description !== undefined) state.description = doc.description;
  if (doc.ui?.viewport) state.viewport = doc.ui.viewport;
  return state;
}

/** Omits the port when it is the default, so output is canonical. */
function toPortRef(
  node: string,
  handle: string | null | undefined,
  fallback: string,
): { node: string; port?: string } {
  return handle == null || handle === fallback ? { node } : { node, port: handle };
}

export function toDefinition(state: EditorState): Workflow {
  const nodes: WorkflowNode[] = state.nodes.filter(isWorkflowNode).map((n) => ({
    id: n.id,
    type: n.type ?? 'default',
    ...(n.data.label !== undefined && { label: n.data.label }),
    join: n.data.join,
    config: n.data.config,
  }));

  const groupIds = new Set(state.nodes.filter(isGroupNode).map((g) => g.id));
  const annotations: Annotation[] = state.nodes.filter(isAnnotationNode).map((n) => {
    const a = n.data.annotation;
    if (a.kind === 'note') return { id: a.id, kind: 'note', text: a.text, color: a.color };
    const members = state.nodes.filter((m) => m.parentId === a.id).map((m) => m.id);
    return { id: a.id, kind: 'group', title: a.title, color: a.color, members };
  });

  const edges: WorkflowEdge[] = state.edges.map((e) => {
    if (!e.source) throw new Error(`Cannot convert edge "${e.id}": it has no source.`);
    if (!e.target) throw new Error(`Cannot convert edge "${e.id}": it has no target.`);
    return {
      id: e.id,
      source: toPortRef(e.source, e.sourceHandle, DEFAULT_SOURCE_PORT),
      target: toPortRef(e.target, e.targetHandle, DEFAULT_TARGET_PORT),
      ...(typeof e.label === 'string' && { label: e.label }),
    };
  });

  // The file always holds absolute positions. A parent that is not a group is ignored.
  const positions: Record<string, { x: number; y: number }> = {};
  const sizes: Record<string, { w: number; h: number }> = {};
  for (const n of state.nodes) {
    const abs = absolutePosition(
      n.parentId !== undefined && !groupIds.has(n.parentId) ? { ...n, parentId: undefined } : n,
      state.nodes,
    );
    positions[n.id] = { x: abs.x, y: abs.y };
    if (isAnnotationNode(n)) {
      const fallback = n.data.annotation.kind === 'group' ? DEFAULT_GROUP_SIZE : DEFAULT_NOTE_SIZE;
      sizes[n.id] = {
        w: n.width ?? n.measured?.width ?? fallback.w,
        h: n.height ?? n.measured?.height ?? fallback.h,
      };
    }
  }

  // Key order is fixed so exports are diffable.
  const candidate = {
    schemaVersion: LATEST_SCHEMA_VERSION,
    id: state.id,
    name: state.name,
    ...(state.description !== undefined && { description: state.description }),
    settings: state.settings,
    variables: state.variables,
    nodes,
    edges,
    annotations,
    ui: {
      ...(state.viewport && { viewport: state.viewport }),
      positions,
      ...(Object.keys(sizes).length > 0 && { sizes }),
    },
  };

  try {
    return WorkflowSchema.parse(candidate);
  } catch (err) {
    if (err instanceof ZodError) {
      const detail = err.issues.map((i) => `${formatPath(i.path)}: ${i.message}`).join('; ');
      throw new Error(`Editor state cannot be represented as a workflow: ${detail}`);
    }
    throw err;
  }
}
