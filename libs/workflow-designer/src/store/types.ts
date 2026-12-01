import type {
  Edge,
  OnConnect,
  OnEdgesChange,
  OnNodesChange,
  Viewport,
  XYPosition,
} from '@xyflow/react';

import type {
  AnnotationNodeData,
  AnnotationPatch,
  AppNode,
  WorkflowNodeData,
} from '@openjcockpit/workflow-designer-core';
import type {
  EditorState,
  ValidationIssue,
  VariableType,
  Workflow,
} from '@openjcockpit/workflow-designer-core';

export interface WorkflowState {
  // Document. Same fields as EditorState, so toDefinition(state) works directly.
  id: string;
  name: string;
  description?: string | undefined;
  settings: Workflow['settings'];
  variables: Workflow['variables'];
  nodes: AppNode[]; // `selected` lives here
  edges: Edge[]; // `selected` lives here
  viewport?: Viewport | undefined;

  // Derived, never set directly by callers.
  issues: ValidationIssue[];

  // True when the current definition differs from the last saved one.
  dirty: boolean;

  // Derived from the history stacks, never set by callers.
  canUndo: boolean;
  canRedo: boolean;
}

export type RenameResult =
  { ok: true } | { ok: false; reason: 'not-found' | 'invalid-id' | 'duplicate-id' };

export type RenameVariableResult =
  { ok: true } | { ok: false; reason: 'not-found' | 'invalid-name' | 'duplicate-name' };

export interface GraphFragment {
  /** Workflow nodes and notes, at absolute positions. Groups are not copied. */
  nodes: Array<{
    id: string;
    type: string;
    position: XYPosition;
    data: WorkflowNodeData | AnnotationNodeData;
    width?: number;
    height?: number;
  }>;
  edges: Array<{
    source: string;
    sourceHandle?: string | null;
    target: string;
    targetHandle?: string | null;
    label?: string;
  }>;
}

export interface WorkflowActions {
  onNodesChange: OnNodesChange<AppNode>;
  onEdgesChange: OnEdgesChange;
  onConnect: OnConnect;
  onViewportChange(viewport: Viewport): void;

  addNode(type: string, position: XYPosition, config?: Record<string, unknown>): string | undefined;
  updateNodeConfig(id: string, config: Record<string, unknown>): void;
  /** Adds a note and selects it. Returns its id. */
  addNote(position: XYPosition): string;
  /** Edits a note or group. `text` applies to notes, `title` to groups. */
  updateAnnotation(id: string, patch: AnnotationPatch): void;
  /** Wraps the given nodes (and notes) in a new group, leaving any group they were in. Undefined with fewer than two. */
  groupNodes(ids: string[]): string | undefined;
  /** Removes a group, keeping its members where they are. */
  ungroup(id: string): void;
  /** Moves a node into a group, or out of any group when `groupId` is undefined. */
  setGroupMembership(nodeId: string, groupId: string | undefined): void;
  updateNodeMeta(id: string, patch: { label?: string | undefined; join?: 'any' | 'all' }): void;
  renameNode(oldId: string, newId: string): RenameResult;
  /** Inserts a fragment with fresh ids in one commit. Returns the new node ids, in fragment order. */
  insertFragment(fragment: GraphFragment, offset: XYPosition): string[];
  removeNodes(ids: string[]): void;
  /** Sets node positions in one undoable step. Ids not in the map are untouched. No-op when nothing moves. */
  applyLayout(positions: Record<string, XYPosition>): void;

  removeEdges(ids: string[]): void;
  updateEdgeLabel(id: string, label: string | undefined): void;

  updateMeta(patch: { name?: string; description?: string | undefined }): void;
  updateSettings(patch: Partial<Workflow['settings']>): void;
  setVariables(variables: Workflow['variables']): void;
  /** Renames a variable and every `{{$vars.old...}}` reference to it, as one undoable step. */
  renameVariable(from: string, to: string): RenameVariableResult;
  /** Changes a variable's type and/or default. A default that no longer fits a new type is dropped; `default: undefined` clears it. */
  updateVariable(name: string, patch: { type?: VariableType; default?: unknown }): void;
  /** Appends a string variable with the first free name (`var1`, `var2`, ...) and returns that name. */
  addVariable(): string;
  /** Removes a variable. References to it are left in place and become problems. */
  removeVariable(name: string): void;

  loadWorkflow(state: EditorState): void;
  reset(): void;
  getDefinition(): Workflow;
  markSaved(): void;

  /** Returns ids of nodes whose state differs after the restore. Empty (and a no-op) when there is nothing to undo. */
  undo(): string[];
  redo(): string[];
  /** Drops all history. */
  clearHistory(): void;
  /** Ends the current typing run so the next edit starts a new undo step. */
  endCoalescing(): void;

  selectNodes(ids: string[]): void;
  selectEdges(ids: string[]): void;
  selectAllNodes(): void;
  clearSelection(): void;
}

export type WorkflowStore = WorkflowState & WorkflowActions;
