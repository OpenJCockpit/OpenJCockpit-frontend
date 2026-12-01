import type { Node, XYPosition } from '@xyflow/react';

import type { AnnotationColor } from './workflow';

export type WorkflowNodeData = {
  label?: string;
  config: Record<string, unknown>;
  join: 'any' | 'all';
};

/** An annotation as the editor holds it. A group's members are its child nodes (`parentId`), not a list. */
export type EditorAnnotation =
  | { id: string; kind: 'note'; text: string; color: AnnotationColor }
  | { id: string; kind: 'group'; title: string; color: AnnotationColor };

/**
 * The workflow-only keys are declared as `undefined` so code that reads `node.data.config` compiles
 * against any node and must handle the missing value. Use `isWorkflowNode` to narrow.
 */
export type AnnotationPatch = { text?: string; title?: string; color?: AnnotationColor };

export type AnnotationNodeData = {
  annotation: EditorAnnotation;
  label?: undefined;
  config?: undefined;
  join?: undefined;
};

export type WorkflowFlowNode = Node<WorkflowNodeData>;
export type AnnotationFlowNode = Node<AnnotationNodeData>;
export type AppNode = WorkflowFlowNode | AnnotationFlowNode;

export const DEFAULT_NOTE_SIZE = { w: 200, h: 120 };
export const MIN_NOTE_SIZE = { w: 120, h: 60 };
/**
 * Groups sit below edges and nodes. React Flow adds 1000 to a selected node's z-index, so this stays
 * negative (-1) even while the group is selected.
 */
export const GROUP_Z_INDEX = -1001;

export const DEFAULT_GROUP_SIZE = { w: 480, h: 300 };
export const MIN_GROUP_SIZE = { w: 120, h: 80 };

/** Node types the editor reserves for annotations. */
export const NOTE_TYPE = 'note';
export const GROUP_TYPE = 'group';

export const isAnnotationNode = (n: AppNode): n is AnnotationFlowNode => 'annotation' in n.data;

/** Whether a node is part of the workflow itself (executable), as opposed to a note or group. */
export const isWorkflowNode = (n: AppNode): n is WorkflowFlowNode => !isAnnotationNode(n);

export const isGroupNode = (
  n: AppNode,
): n is AnnotationFlowNode & { data: { annotation: { kind: 'group' } } } =>
  isAnnotationNode(n) && n.data.annotation.kind === 'group';

/** What a node is called on screen: a workflow node's label, a group's title. Notes have none. */
export function nodeLabelOf(n: AppNode): string | undefined {
  if (isWorkflowNode(n)) return n.data.label;
  return n.data.annotation.kind === 'group' ? n.data.annotation.title : undefined;
}

/** Position on the canvas. Children of a group store theirs relative to it. */
export function absolutePosition(node: AppNode, nodes: readonly AppNode[]): XYPosition {
  if (node.parentId === undefined) return node.position;
  const parent = nodes.find((n) => n.id === node.parentId);
  return parent
    ? { x: parent.position.x + node.position.x, y: parent.position.y + node.position.y }
    : node.position;
}
