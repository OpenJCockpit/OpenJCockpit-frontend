import type { XYPosition } from '@xyflow/react';

import {
  absolutePosition,
  DEFAULT_GROUP_SIZE,
  DEFAULT_NOTE_SIZE,
  isAnnotationNode,
  isGroupNode,
  type AppNode,
} from '@openjcockpit/workflow-designer-core';

export const GROUP_PADDING = 24;

/** What a workflow node measures before React Flow has measured it. */
const FALLBACK_NODE_SIZE = { w: 180, h: 60 };

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function sizeOf(n: AppNode): { w: number; h: number } {
  const fallback = isGroupNode(n)
    ? DEFAULT_GROUP_SIZE
    : isAnnotationNode(n)
      ? DEFAULT_NOTE_SIZE
      : FALLBACK_NODE_SIZE;
  return {
    w: n.measured?.width ?? n.width ?? fallback.w,
    h: n.measured?.height ?? n.height ?? fallback.h,
  };
}

/** Absolute bounds of a node. */
export function rectOf(n: AppNode, nodes: readonly AppNode[]): Rect {
  const p = absolutePosition(n, nodes);
  return { x: p.x, y: p.y, ...sizeOf(n) };
}

export function boundsOf(rects: Rect[]): Rect {
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  return {
    x,
    y,
    w: Math.max(...rects.map((r) => r.x + r.w)) - x,
    h: Math.max(...rects.map((r) => r.y + r.h)) - y,
  };
}

const contains = (r: Rect, p: XYPosition) =>
  p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

/** The group whose bounds contain `point`. The smallest wins when groups overlap. */
export function groupAt(point: XYPosition, nodes: readonly AppNode[]): string | undefined {
  let best: { id: string; area: number } | undefined;
  for (const n of nodes) {
    if (!isGroupNode(n)) continue;
    const r = rectOf(n, nodes);
    if (!contains(r, point)) continue;
    const area = r.w * r.h;
    if (!best || area < best.area) best = { id: n.id, area };
  }
  return best?.id;
}

/** Puts every group before everything else (React Flow needs parents first), keeping relative order. */
export function groupsFirst(nodes: AppNode[]): AppNode[] {
  const groups = nodes.filter(isGroupNode);
  if (groups.length === 0 || nodes.slice(0, groups.length).every(isGroupNode)) return nodes;
  return [...groups, ...nodes.filter((n) => !isGroupNode(n))];
}

function detached(n: AppNode, position: XYPosition): AppNode {
  const copy = { ...n, position };
  delete copy.parentId;
  return copy;
}

/** Moves `id` into `groupId` (or out of any group) without moving it on screen. Groups cannot be members. */
export function reparent(nodes: AppNode[], id: string, groupId: string | undefined): AppNode[] {
  const node = nodes.find((n) => n.id === id);
  if (!node || isGroupNode(node) || node.parentId === groupId) return nodes;
  const abs = absolutePosition(node, nodes);
  const group =
    groupId === undefined ? undefined : nodes.find((n) => n.id === groupId && isGroupNode(n));
  if (groupId !== undefined && !group) return nodes;
  return groupsFirst(
    nodes.map((n) => {
      if (n.id !== id) return n;
      if (!group) return detached(n, abs);
      return {
        ...n,
        parentId: group.id,
        position: { x: abs.x - group.position.x, y: abs.y - group.position.y },
      };
    }),
  );
}

/**
 * After a drag ends: each dragged node joins the group its centre is in, or leaves its group when it is
 * outside all of them. A node still inside its own group stays there.
 */
export function reassignMembership(nodes: AppNode[], draggedIds: Iterable<string>): AppNode[] {
  const dragged = new Set(draggedIds);
  let next = nodes;
  for (const id of dragged) {
    const n = next.find((m) => m.id === id);
    // A child dragged along with its parent did not move relative to it.
    if (!n || isGroupNode(n) || (n.parentId !== undefined && dragged.has(n.parentId))) continue;
    const r = rectOf(n, next);
    const centre = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
    const current = n.parentId === undefined ? undefined : next.find((m) => m.id === n.parentId);
    if (current && contains(rectOf(current, next), centre)) continue;
    next = reparent(next, id, groupAt(centre, next));
  }
  return next;
}

/** Children whose group no longer exists become free nodes at the same place on screen. */
export function releaseOrphans(previous: readonly AppNode[], next: AppNode[]): AppNode[] {
  const ids = new Set(next.map((n) => n.id));
  if (next.every((n) => n.parentId === undefined || ids.has(n.parentId))) return next;
  return next.map((n) => {
    if (n.parentId === undefined || ids.has(n.parentId)) return n;
    const parent = previous.find((p) => p.id === n.parentId);
    return detached(
      n,
      parent
        ? { x: parent.position.x + n.position.x, y: parent.position.y + n.position.y }
        : n.position,
    );
  });
}

/** Sets a group's bounds to `rect`, keeping every member where it is on screen. */
export function fitGroup(nodes: AppNode[], groupId: string, rect: Rect): AppNode[] {
  const group = nodes.find((n) => n.id === groupId);
  if (!group) return nodes;
  const dx = group.position.x - rect.x;
  const dy = group.position.y - rect.y;
  return nodes.map((n) => {
    if (n.id === groupId) {
      return { ...n, position: { x: rect.x, y: rect.y }, width: rect.w, height: rect.h };
    }
    if (n.parentId === groupId) {
      return { ...n, position: { x: n.position.x + dx, y: n.position.y + dy } };
    }
    return n;
  });
}

/** Refits every group that has members to their bounds plus padding. Empty groups are left alone. */
export function refitGroups(nodes: AppNode[]): AppNode[] {
  let next = nodes;
  for (const g of nodes.filter(isGroupNode)) {
    const members = next.filter((n) => n.parentId === g.id);
    if (members.length === 0) continue;
    const b = boundsOf(members.map((m) => rectOf(m, next)));
    next = fitGroup(next, g.id, {
      x: b.x - GROUP_PADDING,
      y: b.y - GROUP_PADDING,
      w: b.w + 2 * GROUP_PADDING,
      h: b.h + 2 * GROUP_PADDING,
    });
  }
  return next;
}
