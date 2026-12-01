import type { Edge } from '@xyflow/react';

import { nodeLabelOf, type AppNode } from '@openjcockpit/workflow-designer-core';
import type { ValidationIssue } from '@openjcockpit/workflow-designer-core';

export type IssueTarget = { kind: 'node' | 'edge' | 'workflow'; label: string };
export type FocusTarget = { nodeIds: string[]; edgeId?: string };

/** Errors before warnings; otherwise keeps the original order. Returns a new array. */
export function sortIssues(issues: ValidationIssue[]): ValidationIssue[] {
  return [
    ...issues.filter((i) => i.level === 'error'),
    ...issues.filter((i) => i.level !== 'error'),
  ];
}

const nodeLabel = (nodes: AppNode[], id: string) => {
  const node = nodes.find((n) => n.id === id);
  return (node && nodeLabelOf(node)) ?? id;
};

/** A readable location for an issue row. Issues whose node or edge is gone fall back to the workflow. */
export function issueTarget(
  issue: ValidationIssue,
  nodes: AppNode[],
  edges: Edge[],
  workflowLabel: string,
): IssueTarget {
  const edge = issue.edgeId ? edges.find((e) => e.id === issue.edgeId) : undefined;
  if (edge) {
    return {
      kind: 'edge',
      label: `${nodeLabel(nodes, edge.source)} → ${nodeLabel(nodes, edge.target)}`,
    };
  }
  const node = issue.nodeId ? nodes.find((n) => n.id === issue.nodeId) : undefined;
  if (node) return { kind: 'node', label: nodeLabelOf(node) ?? node.id };
  return { kind: 'workflow', label: workflowLabel };
}

/** What to select and show for an issue. Edge issues win: the edge is the thing to fix. */
export function focusTargetOf(issue: ValidationIssue, edges: Edge[]): FocusTarget | undefined {
  const edge = issue.edgeId ? edges.find((e) => e.id === issue.edgeId) : undefined;
  if (edge) return { edgeId: edge.id, nodeIds: [edge.source, edge.target] };
  if (issue.nodeId) return { nodeIds: [issue.nodeId] };
  return undefined;
}
