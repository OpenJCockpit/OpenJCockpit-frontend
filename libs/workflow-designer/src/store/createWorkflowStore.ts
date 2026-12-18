import { applyEdgeChanges, applyNodeChanges, type Edge, type NodeChange } from '@xyflow/react';
import { createStore, type StoreApi } from 'zustand/vanilla';

import {
  absolutePosition,
  DEFAULT_NOTE_SIZE,
  isAnnotationNode,
  isGroupNode,
  isWorkflowNode,
  NOTE_TYPE,
  GROUP_TYPE,
  GROUP_Z_INDEX,
  type AppNode,
  type WorkflowFlowNode,
} from '@openjcockpit/workflow-designer-core';
import { findDanglingEdges, isValidConnection, registry } from '../registry';
import {
  SLUG_PATTERN,
  toDefinition,
  type EditorState,
  type Workflow,
} from '@openjcockpit/workflow-designer-core';
import { createHistory } from './history';
import {
  boundsOf,
  GROUP_PADDING,
  groupsFirst,
  refitGroups,
  reassignMembership,
  releaseOrphans,
  rectOf,
  reparent,
} from './groups';
import { newWorkflowId, nextEdgeId, nextNodeId } from './ids';
import { analyzeDocument } from './issues';
import {
  rewriteConfigReferences,
  rewriteConfigReferencesMap,
  rewriteConfigVariableReferences,
} from './rename';
import type { WorkflowState, WorkflowStore } from './types';
import { coerceDefault, nextVariableName } from './variables';

type Patch = Partial<WorkflowState>;

export const HISTORY_LIMIT = 100;
export const COALESCE_MS = 800;

/** The fields that make up an undo step. */
interface HistoryEntry {
  name: string;
  description?: string | undefined;
  settings: Workflow['settings'];
  variables: Workflow['variables'];
  nodes: AppNode[];
  edges: Edge[];
}

const ENTRY_KEYS = ['name', 'description', 'settings', 'variables', 'nodes', 'edges'] as const;

function entryOf(s: HistoryEntry): HistoryEntry {
  const { name, description, settings, variables, nodes, edges } = s;
  return { name, description, settings, variables, nodes, edges };
}

function blankState(): EditorState {
  return {
    id: newWorkflowId(),
    name: 'Untitled workflow',
    settings: {},
    variables: [],
    nodes: [],
    edges: [],
  };
}

function pickDocument(s: EditorState): EditorState {
  const { id, name, description, settings, variables, nodes, edges, viewport } = s;
  return { id, name, description, settings, variables, nodes, edges, viewport };
}

/** Canonical text of a definition. The viewport is excluded so panning never makes a workflow dirty. */
function snapshot(definition: Workflow): string {
  return JSON.stringify({
    ...definition,
    ui: { positions: definition.ui?.positions, sizes: definition.ui?.sizes },
  });
}

function tryDefinition(state: EditorState): Workflow | undefined {
  try {
    return toDefinition(state);
  } catch {
    return undefined;
  }
}

/** Sets `data.invalid` / `className` on edges that are (no longer) dangling. Unchanged edges keep identity. */
function flagDanglingEdges(nodes: AppNode[], edges: Edge[]): Edge[] {
  const dangling = new Set(findDanglingEdges(nodes, edges).map((d) => d.edgeId));
  let changed = false;
  const next = edges.map((edge) => {
    const flagged = edge.data?.invalid === true;
    const should = dangling.has(edge.id);
    if (flagged === should) return edge;
    changed = true;
    if (should) {
      return { ...edge, data: { ...edge.data, invalid: true }, className: 'edge-invalid' };
    }
    const data = { ...edge.data };
    delete data.invalid;
    const cleared = { ...edge, data };
    delete cleared.className;
    return cleared;
  });
  return changed ? next : edges;
}

export function createWorkflowStore(initial?: EditorState): StoreApi<WorkflowStore> {
  const start = initial ?? blankState();
  const startEdges = flagDanglingEdges(start.nodes, start.edges);
  const startAnalysis = analyzeDocument({ ...start, edges: startEdges });
  let savedSnapshot: string | null = startAnalysis.definition
    ? snapshot(startAnalysis.definition)
    : null;

  const isDirty = (definition: Workflow | undefined) =>
    definition === undefined || savedSnapshot === null || snapshot(definition) !== savedSnapshot;

  return createStore<WorkflowStore>()((set, get) => {
    /**
     * The one place document state changes. `document` marks a change to what gets saved (recomputes
     * `dirty`); `revalidate` also reruns validation and the dangling-edge pass. `baseline` makes the
     * result the saved state.
     */
    const history = createHistory<HistoryEntry>({ limit: HISTORY_LIMIT });
    let openStep = false; // a step was pushed in this tick; further commits belong to the same gesture
    let lastKey: string | undefined;
    let lastKeyAt = 0;
    let dragBase: HistoryEntry | undefined;

    function resetRuns() {
      openStep = false;
      lastKey = undefined;
      dragBase = undefined;
    }

    /** Pushes the pre-change entry unless this change belongs to the current gesture or typing run. */
    function record(
      state: WorkflowState,
      patch: Patch,
      opts: { coalesce?: string; base?: HistoryEntry },
    ) {
      dragBase = undefined;
      if (!opts.base && ENTRY_KEYS.every((k) => !(k in patch) || patch[k] === state[k])) return;
      if (openStep) return;
      const now = Date.now();
      if (
        opts.coalesce !== undefined &&
        opts.coalesce === lastKey &&
        now - lastKeyAt < COALESCE_MS
      ) {
        lastKeyAt = now;
        return;
      }
      lastKey = opts.coalesce;
      lastKeyAt = now;
      history.push(opts.base ?? entryOf(state));
      openStep = true;
      queueMicrotask(() => {
        openStep = false;
      });
    }

    /**
     * The one place document state changes. `document` marks a change to what gets saved (recomputes
     * `dirty`); `revalidate` also reruns validation and the dangling-edge pass. `baseline` makes the
     * result the saved state and starts a fresh history. `history: 'skip'` is for undo and redo.
     * `coalesce` merges rapid successive changes with the same key into one step; `base` overrides the
     * state recorded as the step's "before".
     */
    function commit(
      patch: Patch,
      opts: {
        document: boolean;
        revalidate: boolean;
        baseline?: boolean;
        history?: 'skip';
        coalesce?: string;
        base?: HistoryEntry;
      },
    ) {
      set((state) => {
        if (!opts.document) return patch;
        if (opts.baseline) {
          history.clear();
          resetRuns();
        } else if (opts.history !== 'skip') {
          record(state, patch, opts);
        }
        const next: Patch = { ...patch };
        const merged = { ...state, ...next };
        if (opts.revalidate) {
          next.edges = flagDanglingEdges(merged.nodes, merged.edges);
          const { definition, issues } = analyzeDocument({ ...merged, edges: next.edges });
          if (opts.baseline) savedSnapshot = definition ? snapshot(definition) : null;
          next.issues = issues;
          next.dirty = isDirty(definition);
        } else {
          next.dirty = isDirty(tryDefinition(merged));
        }
        next.canUndo = history.canUndo();
        next.canRedo = history.canRedo();
        return next;
      });
    }

    const nodeIndex = (id: string) => get().nodes.findIndex((n) => n.id === id);

    function replaceNode(
      id: string,
      fn: (n: AppNode) => AppNode,
      revalidate = true,
      coalesce?: string,
    ) {
      const i = nodeIndex(id);
      if (i === -1) return;
      const nodes = get().nodes.slice();
      nodes[i] = fn(nodes[i]!);
      commit({ nodes }, { document: true, revalidate, coalesce });
    }

    /** Like replaceNode, for the workflow nodes that have a config. Notes and groups are left alone. */
    function replaceWorkflowNode(
      id: string,
      fn: (n: WorkflowFlowNode) => WorkflowFlowNode,
      coalesce?: string,
    ) {
      replaceNode(id, (n) => (isWorkflowNode(n) ? fn(n) : n), true, coalesce);
    }

    function deselected<T extends { selected?: boolean }>(items: T[]): T[] {
      return items.some((i) => i.selected)
        ? items.map((i) => (i.selected ? { ...i, selected: false } : i))
        : items;
    }

    /** Restores the previous (undo) or next (redo) entry and returns the ids of nodes that differ. */
    function travel(direction: 'undo' | 'redo'): string[] {
      const entry = history[direction](entryOf(get()));
      if (!entry) return [];
      resetRuns();
      const before = new Map(get().nodes.map((n) => [n.id, n]));
      commit({ ...entry }, { document: true, revalidate: true, history: 'skip' });
      const ids = new Set<string>();
      for (const n of entry.nodes) if (before.get(n.id) !== n) ids.add(n.id);
      for (const id of before.keys()) if (!entry.nodes.some((n) => n.id === id)) ids.add(id);
      return [...ids];
    }

    return {
      ...start,
      canUndo: false,
      canRedo: false,
      edges: startEdges,
      issues: startAnalysis.issues,
      dirty: false,

      onNodesChange: (changes: NodeChange<AppNode>[]) => {
        const structural = changes.some(
          (c) => c.type === 'add' || c.type === 'remove' || c.type === 'replace',
        );
        // A note or group being resized from its handles. A gesture, so it is one undo step and it dirties.
        const resizing = changes.find(
          (c): c is Extract<NodeChange<AppNode>, { type: 'dimensions' }> =>
            c.type === 'dimensions' && !!c.setAttributes,
        );
        const dragEnd =
          !resizing && changes.some((c) => c.type === 'position' && c.dragging !== true);
        if (!dragBase && changes.some((c) => c.type === 'position' && c.dragging === true)) {
          dragBase = entryOf(get());
        }
        let nodes = releaseOrphans(get().nodes, applyNodeChanges(changes, get().nodes));
        if (resizing) {
          commit(
            { nodes },
            { document: true, revalidate: false, coalesce: `resize:${resizing.id}` },
          );
          return;
        }
        if (dragEnd && !structural) {
          // A dragged node that ends inside (or outside) a group joins (or leaves) it, within the same undo step.
          nodes = reassignMembership(
            nodes,
            changes.flatMap((c) => (c.type === 'position' && c.dragging === false ? [c.id] : [])),
          );
        }
        if (dragEnd && !structural && dragBase) {
          const base = dragBase;
          const before = new Map(base.nodes.map((n) => [n.id, n.position]));
          const moved = nodes.some((n) => {
            const p = before.get(n.id);
            return p !== undefined && (p.x !== n.position.x || p.y !== n.position.y);
          });
          commit(
            { nodes },
            moved
              ? { document: true, revalidate: false, base }
              : { document: true, revalidate: false, history: 'skip' },
          );
          return;
        }
        commit({ nodes }, { document: structural || dragEnd, revalidate: structural });
      },

      onEdgesChange: (changes) => {
        const structural = changes.some(
          (c) => c.type === 'add' || c.type === 'remove' || c.type === 'replace',
        );
        commit(
          { edges: applyEdgeChanges(changes, get().edges) },
          { document: structural, revalidate: structural },
        );
      },

      onConnect: (connection) => {
        const { nodes, edges } = get();
        if (!isValidConnection(connection, nodes, edges)) return;
        const edge: Edge = {
          id: nextEdgeId(edges.map((e) => e.id)),
          source: connection.source,
          sourceHandle: connection.sourceHandle,
          target: connection.target,
          targetHandle: connection.targetHandle,
        };
        commit({ edges: [...edges, edge] }, { document: true, revalidate: true });
      },

      onViewportChange: (viewport) => commit({ viewport }, { document: false, revalidate: false }),

      addNode: (type, position, config) => {
        const def = registry.get(type);
        if (!def) return undefined;
        const { nodes } = get();
        const id = nextNodeId(
          type,
          nodes.map((n) => n.id),
        );
        const node: AppNode = {
          id,
          type,
          position,
          selected: true,
          data: {
            config: structuredClone({
              ...(def.def.defaultConfig as Record<string, unknown>),
              ...config,
            }),
            join: 'any',
          },
        };
        commit({ nodes: [...deselected(nodes), node] }, { document: true, revalidate: true });
        return id;
      },

      addNote: (position) => {
        const { nodes } = get();
        const id = nextNodeId(
          NOTE_TYPE,
          nodes.map((n) => n.id),
        );
        const node: AppNode = {
          id,
          type: NOTE_TYPE,
          position,
          selected: true,
          width: DEFAULT_NOTE_SIZE.w,
          height: DEFAULT_NOTE_SIZE.h,
          data: { annotation: { id, kind: 'note', text: '', color: 'yellow' } },
        };
        commit({ nodes: [...deselected(nodes), node] }, { document: true, revalidate: true });
        return id;
      },

      updateAnnotation: (id, patch) =>
        replaceNode(
          id,
          (n) => {
            if (!isAnnotationNode(n)) return n;
            const a = n.data.annotation;
            const color = patch.color ?? a.color;
            const annotation =
              a.kind === 'note'
                ? { ...a, color, text: patch.text ?? a.text }
                : { ...a, color, title: patch.title ?? a.title };
            return { ...n, data: { annotation } };
          },
          true,
          `annotation:${id}:${Object.keys(patch).join()}`,
        ),

      groupNodes: (ids) => {
        const { nodes } = get();
        const wanted = new Set(ids);
        const members = nodes.filter((n) => wanted.has(n.id) && !isGroupNode(n));
        if (members.length < 2) return undefined;
        const id = nextNodeId(
          GROUP_TYPE,
          nodes.map((n) => n.id),
        );
        const b = boundsOf(members.map((m) => rectOf(m, nodes)));
        const origin = { x: b.x - GROUP_PADDING, y: b.y - GROUP_PADDING };
        const memberIds = new Set(members.map((m) => m.id));
        const group: AppNode = {
          id,
          type: GROUP_TYPE,
          position: origin,
          zIndex: GROUP_Z_INDEX,
          selected: true,
          width: b.w + 2 * GROUP_PADDING,
          height: b.h + 2 * GROUP_PADDING,
          data: { annotation: { id, kind: 'group', title: 'Group', color: 'blue' } },
        };
        const moved = nodes.map((n) => {
          if (!memberIds.has(n.id)) return n.selected ? { ...n, selected: false } : n;
          const abs = absolutePosition(n, nodes);
          return {
            ...n,
            selected: false,
            parentId: id,
            position: { x: abs.x - origin.x, y: abs.y - origin.y },
          };
        });
        commit(
          { nodes: groupsFirst([group, ...moved]), edges: deselected(get().edges) },
          { document: true, revalidate: true },
        );
        return id;
      },

      ungroup: (id) => {
        const { nodes } = get();
        const group = nodes.find((n) => n.id === id);
        if (!group || !isGroupNode(group)) return;
        commit(
          {
            nodes: releaseOrphans(
              nodes,
              nodes.filter((n) => n.id !== id),
            ),
          },
          { document: true, revalidate: true },
        );
      },

      setGroupMembership: (nodeId, groupId) => {
        const { nodes } = get();
        const next = reparent(nodes, nodeId, groupId);
        if (next !== nodes) commit({ nodes: next }, { document: true, revalidate: true });
      },

      updateNodeConfig: (id, config) =>
        replaceWorkflowNode(id, (n) => ({ ...n, data: { ...n.data, config } }), `config:${id}`),

      updateNodeMeta: (id, patch) =>
        replaceWorkflowNode(
          id,
          (n) => {
            const data = { ...n.data };
            if ('label' in patch) {
              if (patch.label === undefined) delete data.label;
              else data.label = patch.label;
            }
            if (patch.join !== undefined) data.join = patch.join;
            return { ...n, data };
          },
          `meta:${id}`,
        ),

      renameNode: (oldId, newId) => {
        const { nodes, edges } = get();
        if (!nodes.some((n) => n.id === oldId)) return { ok: false, reason: 'not-found' };
        if (!SLUG_PATTERN.test(newId)) return { ok: false, reason: 'invalid-id' };
        if (oldId === newId) return { ok: true };
        if (nodes.some((n) => n.id === newId)) return { ok: false, reason: 'duplicate-id' };
        commit(
          {
            nodes: nodes.map((n) => {
              const parentId = n.parentId === oldId ? newId : n.parentId;
              if (!isWorkflowNode(n)) {
                const annotation =
                  n.id === oldId ? { ...n.data.annotation, id: newId } : n.data.annotation;
                if (n.id !== oldId && parentId === n.parentId) return n;
                return {
                  ...n,
                  id: n.id === oldId ? newId : n.id,
                  ...(parentId !== undefined && { parentId }),
                  data: { annotation },
                };
              }
              const config = rewriteConfigReferences(n.data.config, oldId, newId);
              if (n.id !== oldId && config === n.data.config && parentId === n.parentId) return n;
              return {
                ...n,
                id: n.id === oldId ? newId : n.id,
                ...(parentId !== undefined && { parentId }),
                data: { ...n.data, config },
              };
            }),
            edges: edges.map((e) =>
              e.source === oldId || e.target === oldId
                ? {
                    ...e,
                    source: e.source === oldId ? newId : e.source,
                    target: e.target === oldId ? newId : e.target,
                  }
                : e,
            ),
          },
          { document: true, revalidate: true },
        );
        return { ok: true };
      },

      insertFragment: (fragment, offset) => {
        const { nodes, edges } = get();
        const takenNodeIds = new Set(nodes.map((n) => n.id));
        const idMap = new Map<string, string>();
        for (const n of fragment.nodes) {
          const isNote = 'annotation' in n.data;
          if (isNote ? n.type !== NOTE_TYPE : !registry.get(n.type)) continue;
          const id = nextNodeId(n.type, takenNodeIds);
          takenNodeIds.add(id);
          idMap.set(n.id, id);
        }
        const added: AppNode[] = [];
        for (const n of fragment.nodes) {
          const id = idMap.get(n.id);
          if (id === undefined) continue;
          const position = { x: n.position.x + offset.x, y: n.position.y + offset.y };
          const data = structuredClone(n.data);
          if ('annotation' in data) {
            const a = data.annotation;
            if (a.kind !== 'note') continue;
            added.push({
              id,
              type: n.type,
              position,
              selected: true,
              width: n.width ?? DEFAULT_NOTE_SIZE.w,
              height: n.height ?? DEFAULT_NOTE_SIZE.h,
              data: { annotation: { ...a, id } },
            });
            continue;
          }
          data.config = rewriteConfigReferencesMap(data.config, idMap);
          added.push({ id, type: n.type, position, selected: true, data });
        }
        const takenEdgeIds = new Set(edges.map((e) => e.id));
        const addedEdges: Edge[] = [];
        for (const e of fragment.edges) {
          const source = idMap.get(e.source);
          const target = idMap.get(e.target);
          if (source === undefined || target === undefined) continue;
          const id = nextEdgeId(takenEdgeIds);
          takenEdgeIds.add(id);
          addedEdges.push({
            id,
            source,
            sourceHandle: e.sourceHandle,
            target,
            targetHandle: e.targetHandle,
            ...(e.label !== undefined ? { label: e.label } : {}),
          });
        }
        if (added.length === 0) return [];
        commit(
          { nodes: [...deselected(nodes), ...added], edges: [...deselected(edges), ...addedEdges] },
          { document: true, revalidate: true },
        );
        return added.map((n) => n.id);
      },

      removeNodes: (ids) => {
        const gone = new Set(ids);
        const { nodes, edges } = get();
        commit(
          {
            // Deleting a group frees its members; it does not delete them.
            nodes: releaseOrphans(
              nodes,
              nodes.filter((n) => !gone.has(n.id)),
            ),
            edges: edges.filter((e) => !gone.has(e.source) && !gone.has(e.target)),
          },
          { document: true, revalidate: true },
        );
      },

      applyLayout: (positions) => {
        const before = get().nodes;
        // Layout positions are absolute. Members of a group are placed relative to it, then groups refit to their members.
        let moved = false;
        let nodes = before.map((n) => {
          const p = positions[n.id];
          if (!p || !isWorkflowNode(n)) return n;
          const parent =
            n.parentId === undefined ? undefined : before.find((g) => g.id === n.parentId);
          const position = parent
            ? { x: p.x - parent.position.x, y: p.y - parent.position.y }
            : { x: p.x, y: p.y };
          if (position.x === n.position.x && position.y === n.position.y) return n;
          moved = true;
          return { ...n, position };
        });
        if (!moved) return;
        nodes = refitGroups(nodes);
        commit({ nodes }, { document: true, revalidate: false });
      },

      removeEdges: (ids) => {
        const gone = new Set(ids);
        commit(
          { edges: get().edges.filter((e) => !gone.has(e.id)) },
          { document: true, revalidate: true },
        );
      },

      updateEdgeLabel: (id, label) => {
        commit(
          {
            edges: get().edges.map((e) => {
              if (e.id !== id) return e;
              const next = { ...e };
              delete next.label;
              return label === undefined ? next : { ...next, label };
            }),
          },
          { document: true, revalidate: false, coalesce: `edge-label:${id}` },
        );
      },

      updateMeta: (patch) =>
        commit(patch, { document: true, revalidate: false, coalesce: 'workflow-meta' }),
      updateSettings: (patch) =>
        commit({ settings: { ...get().settings, ...patch } }, { document: true, revalidate: true }),
      setVariables: (variables) => commit({ variables }, { document: true, revalidate: true }),

      renameVariable: (from, to) => {
        const { variables, nodes } = get();
        if (!variables.some((v) => v.name === from)) return { ok: false, reason: 'not-found' };
        if (!SLUG_PATTERN.test(to)) return { ok: false, reason: 'invalid-name' };
        if (from === to) return { ok: true };
        if (variables.some((v) => v.name === to)) return { ok: false, reason: 'duplicate-name' };
        commit(
          {
            variables: variables.map((v) => (v.name === from ? { ...v, name: to } : v)),
            nodes: nodes.map((n) => {
              if (!isWorkflowNode(n)) return n;
              const config = rewriteConfigVariableReferences(n.data.config, from, to);
              return config === n.data.config ? n : { ...n, data: { ...n.data, config } };
            }),
          },
          { document: true, revalidate: true },
        );
        return { ok: true };
      },

      updateVariable: (name, patch) => {
        const { variables } = get();
        if (!variables.some((v) => v.name === name)) return;
        commit(
          {
            variables: variables.map((v) => {
              if (v.name !== name) return v;
              const type = patch.type ?? v.type;
              const wanted = 'default' in patch ? patch.default : v.default;
              const value = type === v.type ? wanted : coerceDefault(wanted, type);
              return { name: v.name, type, ...(value !== undefined ? { default: value } : {}) };
            }),
          },
          { document: true, revalidate: true },
        );
      },

      addVariable: () => {
        const { variables } = get();
        const name = nextVariableName(variables.map((v) => v.name));
        commit(
          { variables: [...variables, { name, type: 'string' }] },
          { document: true, revalidate: true },
        );
        return name;
      },

      removeVariable: (name) => {
        const { variables } = get();
        if (!variables.some((v) => v.name === name)) return;
        commit(
          { variables: variables.filter((v) => v.name !== name) },
          { document: true, revalidate: true },
        );
      },

      loadWorkflow: (state) => {
        const doc = pickDocument(state);
        commit(
          { ...doc, nodes: deselected(doc.nodes), edges: deselected(doc.edges) },
          { document: true, revalidate: true, baseline: true },
        );
      },

      reset: () => get().loadWorkflow(blankState()),

      getDefinition: () => toDefinition(pickDocument(get())),

      markSaved: () => {
        const definition = tryDefinition(pickDocument(get()));
        if (!definition) return;
        savedSnapshot = snapshot(definition);
        set({ dirty: false });
      },

      undo: () => travel('undo'),
      redo: () => travel('redo'),
      clearHistory: () => {
        history.clear();
        resetRuns();
        set({ canUndo: false, canRedo: false });
      },
      endCoalescing: () => {
        lastKey = undefined;
      },

      selectNodes: (ids) => {
        const want = new Set(ids);
        const { nodes, edges } = get();
        commit(
          {
            nodes: nodes.map((n) =>
              !!n.selected === want.has(n.id) ? n : { ...n, selected: want.has(n.id) },
            ),
            edges: deselected(edges),
          },
          { document: false, revalidate: false },
        );
      },

      selectEdges: (ids) => {
        const want = new Set(ids);
        const { nodes, edges } = get();
        commit(
          {
            nodes: deselected(nodes),
            edges: edges.map((e) =>
              !!e.selected === want.has(e.id) ? e : { ...e, selected: want.has(e.id) },
            ),
          },
          { document: false, revalidate: false },
        );
      },

      selectAllNodes: () => get().selectNodes(get().nodes.map((n) => n.id)),

      clearSelection: () => get().selectNodes([]),
    };
  });
}
