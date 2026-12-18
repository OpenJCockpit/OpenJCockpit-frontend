import type { Edge } from '@xyflow/react';

import {
  isAnnotationNode,
  isGroupNode,
  isWorkflowNode,
  nodeLabelOf,
  type AppNode,
} from '@openjcockpit/workflow-designer-core';
import { registry } from '../../registry';
import { getNodeType, resolvePort, type Port } from '@openjcockpit/workflow-designer-core';
import { nodeTypeLabel, portLabel, tr } from '../../labels';

const WORDS_IN_NOTE_LABEL = 6;

function firstWords(text: string, count: number): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  return words.length > count ? `${words.slice(0, count).join(' ')}…` : words.join(' ');
}

/** ARIA's `group` role (what xyflow gives every node) has no name-from-content, so every node needs an explicit `ariaLabel`. */
export function ariaLabelForNode(n: AppNode): string {
  if (isGroupNode(n)) {
    const title = n.data.annotation.title;
    return tr('aria.group', `Group: ${title || 'Untitled group'}`, {
      title: title || tr('group.untitled', 'Untitled group'),
    });
  }
  if (isAnnotationNode(n) && n.data.annotation.kind === 'note') {
    const words = firstWords(n.data.annotation.text, WORDS_IN_NOTE_LABEL);
    return words ? tr('aria.note', `Note: ${words}`, { words }) : tr('annotations.note', 'Note');
  }
  const entry = registry.get(n.type ?? '');
  const typeLabel = entry
    ? nodeTypeLabel(entry.def.type, entry.def.label)
    : (n.type ?? tr('aria.node', 'Node'));
  const name = n.data.label ?? n.id;
  const summary = entry?.summary(n.data.config) ?? '';
  return summary ? `${typeLabel}: ${name}, ${summary}` : `${typeLabel}: ${name}`;
}

/** A node's ports for the given direction, or `undefined` for an unknown type or a config that doesn't currently parse. */
function portOf(
  node: AppNode,
  handle: string | null | undefined,
  direction: 'in' | 'out',
): { type: string; port: Port } | undefined {
  if (!isWorkflowNode(node) || node.type === undefined) return undefined;
  const def = getNodeType(node.type);
  if (!def) return undefined;
  const parsed = def.configSchema.safeParse(node.data.config);
  if (!parsed.success) return undefined;
  const id = resolvePort({ port: handle ?? undefined }, direction);
  const port = def.ports(parsed.data).find((p) => p.id === id && p.direction === direction);
  return port && { type: node.type, port };
}

/** xyflow's own fallback (`Edge from X to Y`) is already reasonable; this adds port names, the edge's own label, and a branch suffix. */
export function ariaLabelForEdge(edge: Edge, nodes: AppNode[]): string {
  const sourceNode = nodes.find((n) => n.id === edge.source);
  const targetNode = nodes.find((n) => n.id === edge.target);
  const sourceName = (sourceNode && nodeLabelOf(sourceNode)) ?? edge.source;
  const targetName = (targetNode && nodeLabelOf(targetNode)) ?? edge.target;
  const sourcePort = sourceNode && portOf(sourceNode, edge.sourceHandle, 'out');
  const targetPort = targetNode && portOf(targetNode, edge.targetHandle, 'in');
  const nameOfPort = (found: typeof sourcePort) =>
    found && portLabel(found.type, found.port.id, found.port.label ?? found.port.id);
  const sourcePortName = nameOfPort(sourcePort);
  const targetPortName = nameOfPort(targetPort);
  const from = sourcePortName ? `${sourceName} (${sourcePortName})` : sourceName;
  const to = targetPortName ? `${targetName} (${targetPortName})` : targetName;
  let label = tr('aria.edge', `Edge from ${from} to ${to}`, { from, to });
  if (sourcePort?.port.branch && sourcePortName) {
    label += `, ${tr('aria.branch', `${sourcePortName} branch`, { name: sourcePortName })}`;
  }
  if (typeof edge.label === 'string' && edge.label !== '') {
    label += `, ${tr('aria.labeled', `labeled "${edge.label}"`, { label: edge.label })}`;
  }
  return label;
}
