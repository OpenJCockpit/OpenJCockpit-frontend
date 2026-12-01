import type { ComponentType } from 'react';
import type { NodeProps, NodeTypes } from '@xyflow/react';

import type { WorkflowFlowNode } from '@openjcockpit/workflow-designer-core';
import type { AnnotationType, EditorNodeType, Registry } from './types';

export function createRegistry(
  entries: EditorNodeType[],
  fallback: ComponentType<NodeProps<WorkflowFlowNode>>,
  annotations: AnnotationType[] = [],
): Registry {
  const byType = new Map<string, EditorNodeType>();
  for (const entry of entries) {
    if (byType.has(entry.def.type)) {
      throw new Error(`Duplicate node type "${entry.def.type}" in registry.`);
    }
    byType.set(entry.def.type, entry);
  }
  const list = [...entries];

  // Built once: React Flow re-mounts every node if this identity changes. `default` is what React
  // Flow renders for a type it doesn't know.
  const nodeTypes: NodeTypes = { default: fallback };
  for (const entry of list) nodeTypes[entry.def.type] = entry.component as NodeTypes[string];
  const annotationByKind = new Map<string, AnnotationType>();
  for (const a of annotations) {
    if (annotationByKind.has(a.kind) || byType.has(a.kind)) {
      throw new Error(`Duplicate node type "${a.kind}" in registry.`);
    }
    annotationByKind.set(a.kind, a);
    nodeTypes[a.kind] = a.component as NodeTypes[string];
  }

  return {
    get: (type) => byType.get(type),
    list: () => [...list],
    annotations: () => [...annotations],
    getAnnotation: (kind) => annotationByKind.get(kind),
    nodeTypes,
    fallback,
  };
}
