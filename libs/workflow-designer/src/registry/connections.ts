import type { Connection, Edge } from '@xyflow/react';

import { isWorkflowNode, nodeLabelOf, type AppNode } from '@openjcockpit/workflow-designer-core';
import { getNodeType, resolvePort, type Port } from '@openjcockpit/workflow-designer-core';

export interface DanglingEdge {
  edgeId: string;
  nodeId: string;
  handle: string;
  side: 'source' | 'target';
  reason: 'missing' | 'direction';
}

/** Ports of a node, or undefined when its type is unknown or its config doesn't parse. */
export function portsOf(node: AppNode): Port[] | undefined {
  if (!isWorkflowNode(node)) return undefined;
  const def = getNodeType(node.type ?? '');
  if (!def) return undefined;
  const parsed = def.configSchema.safeParse(node.data.config);
  return parsed.success ? def.ports(parsed.data) : undefined;
}

export function findDanglingEdges(nodes: AppNode[], edges: Edge[]): DanglingEdge[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const portCache = new Map<string, Port[] | undefined>();
  const portsFor = (id: string) => {
    if (!portCache.has(id)) {
      const node = byId.get(id);
      portCache.set(id, node ? portsOf(node) : undefined);
    }
    return portCache.get(id);
  };

  const result: DanglingEdge[] = [];
  for (const edge of edges) {
    const sides = [
      {
        side: 'source',
        nodeId: edge.source,
        handle: resolvePort({ port: edge.sourceHandle ?? undefined }, 'out'),
        want: 'out',
      },
      {
        side: 'target',
        nodeId: edge.target,
        handle: resolvePort({ port: edge.targetHandle ?? undefined }, 'in'),
        want: 'in',
      },
    ] as const;
    for (const { side, nodeId, handle, want } of sides) {
      const ports = portsFor(nodeId);
      if (!ports) continue;
      const port = ports.find((p) => p.id === handle);
      if (!port) result.push({ edgeId: edge.id, nodeId, handle, side, reason: 'missing' });
      else if (port.direction !== want) {
        result.push({ edgeId: edge.id, nodeId, handle, side, reason: 'direction' });
      }
    }
  }
  return result;
}

export type ConnectionRefusal =
  'self' | 'duplicate' | 'no-source-port' | 'no-target-port' | 'missing-node' | 'type-mismatch';
type RefusalParams = Record<string, string>;
export type ConnectionVerdict =
  { ok: true } | { ok: false; reason: ConnectionRefusal; message: string; params?: RefusalParams };

const refuse = (
  reason: ConnectionRefusal,
  message: string,
  params?: RefusalParams,
): ConnectionVerdict => ({
  ok: false,
  reason,
  message,
  params,
});
const nameOf = (node: AppNode) => nodeLabelOf(node) ?? node.id;

/** Decides whether a connection may be created, and says why not when it may not. */
export function explainConnection(
  connection: Connection | Edge,
  nodes: AppNode[],
  edges: Edge[],
): ConnectionVerdict {
  const { source, target } = connection;
  if (!source || !target) return refuse('missing-node', 'The node no longer exists.');
  if (source === target) return refuse('self', "A node can't connect to itself.");
  const sourceNode = nodes.find((n) => n.id === source);
  const targetNode = nodes.find((n) => n.id === target);
  if (!sourceNode || !targetNode) return refuse('missing-node', 'The node no longer exists.');
  if (!isWorkflowNode(sourceNode) || !isWorkflowNode(targetNode)) {
    return refuse('missing-node', "Notes and groups can't be connected.", { kind: 'annotation' });
  }

  const sourceHandle = resolvePort({ port: connection.sourceHandle ?? undefined }, 'out');
  const targetHandle = resolvePort({ port: connection.targetHandle ?? undefined }, 'in');

  // Unknown types (and unparseable configs) are allowed through.
  const sourcePorts = portsOf(sourceNode);
  if (sourcePorts && !sourcePorts.some((p) => p.id === sourceHandle && p.direction === 'out')) {
    return refuse(
      'no-source-port',
      `"${nameOf(sourceNode)}" has no output port "${sourceHandle}".`,
      { node: nameOf(sourceNode), port: sourceHandle },
    );
  }
  const targetPorts = portsOf(targetNode);
  if (targetPorts && !targetPorts.some((p) => p.id === targetHandle && p.direction === 'in')) {
    return refuse(
      'no-target-port',
      `"${nameOf(targetNode)}" has no input port "${targetHandle}".`,
      {
        node: nameOf(targetNode),
        port: targetHandle,
      },
    );
  }

  const sourceType = sourcePorts?.find((p) => p.id === sourceHandle)?.dataType;
  const targetType = targetPorts?.find((p) => p.id === targetHandle)?.dataType;
  if (sourceType && targetType && sourceType !== targetType) {
    return refuse(
      'type-mismatch',
      `"${nameOf(sourceNode)}" outputs ${sourceType}, but "${nameOf(targetNode)}" expects ${targetType}.`,
      {
        source: nameOf(sourceNode),
        sourceType,
        target: nameOf(targetNode),
        targetType,
      },
    );
  }

  const duplicate = edges.some(
    (e) =>
      e.source === source &&
      e.target === target &&
      resolvePort({ port: e.sourceHandle ?? undefined }, 'out') === sourceHandle &&
      resolvePort({ port: e.targetHandle ?? undefined }, 'in') === targetHandle,
  );
  return duplicate ? refuse('duplicate', 'These two ports are already connected.') : { ok: true };
}

export const isValidConnection = (
  connection: Connection | Edge,
  nodes: AppNode[],
  edges: Edge[],
): boolean => explainConnection(connection, nodes, edges).ok;

export interface ConnectCandidatePort {
  id: string;
  label: string;
  ok: boolean;
  /** The refusal, when `!ok` and it's still worth listing the port disabled (e.g. a duplicate). */
  message?: string;
  /** `message`'s verdict reason, so a UI can translate it. */
  reason?: ConnectionRefusal;
}

export interface ConnectCandidateNode {
  nodeId: string;
  label: string;
  /** Only ports worth showing: valid ones, plus a refused one only when the refusal is about that
   *  exact pairing (e.g. "already connected") rather than a structural mismatch. */
  ports: ConnectCandidatePort[];
}

/**
 * Other nodes (and their ports) that could be the far end of a connection from `fromPort` of
 * `fromNodeId`, for building the context menu's "Connect…" (`fromDirection: 'out'`) or
 * "Connect to…" (`fromDirection: 'in'`) submenu. A node with no viable port is left out entirely;
 * `explainConnection` already re-validates on the actual `onConnect`, so this only needs to be a
 * good-enough filter, not a perfect one.
 */
export function connectionCandidates(
  fromNodeId: string,
  fromPort: string,
  fromDirection: 'out' | 'in',
  nodes: AppNode[],
  edges: Edge[],
): ConnectCandidateNode[] {
  const wantDirection = fromDirection === 'out' ? 'in' : 'out';
  const result: ConnectCandidateNode[] = [];
  for (const node of nodes) {
    if (node.id === fromNodeId || !isWorkflowNode(node)) continue;
    const ports = (portsOf(node) ?? []).filter((p) => p.direction === wantDirection);
    if (ports.length === 0) continue;
    const entries: ConnectCandidatePort[] = [];
    for (const port of ports) {
      const connection =
        fromDirection === 'out'
          ? { source: fromNodeId, sourceHandle: fromPort, target: node.id, targetHandle: port.id }
          : { source: node.id, sourceHandle: port.id, target: fromNodeId, targetHandle: fromPort };
      const verdict = explainConnection(connection, nodes, edges);
      if (verdict.ok) entries.push({ id: port.id, label: port.label ?? port.id, ok: true });
      else if (verdict.reason === 'duplicate') {
        entries.push({
          id: port.id,
          label: port.label ?? port.id,
          ok: false,
          message: verdict.message,
          reason: verdict.reason,
        });
      }
      // Every other refusal (self, type mismatch, missing ports...) is structural, not specific to
      // this pairing being worth a look, so it's left off rather than shown as a dead entry.
    }
    if (entries.length > 0) result.push({ nodeId: node.id, label: nameOf(node), ports: entries });
  }
  return result;
}
