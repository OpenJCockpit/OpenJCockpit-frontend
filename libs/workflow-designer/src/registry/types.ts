import type { ComponentType } from 'react';
import type { NodeProps, NodeTypes } from '@xyflow/react';

import type {
  AnnotationFlowNode,
  AnnotationPatch,
  EditorAnnotation,
  WorkflowFlowNode,
} from '@openjcockpit/workflow-designer-core';
import type { NodeTypeDef, ValidationIssue } from '@openjcockpit/workflow-designer-core';

export type NodeCategory = 'io' | 'llm' | 'jev' | 'logic' | 'data' | 'tools' | 'annotations';

export interface PaletteVariant {
  id: string; // unique within the type: 'prompt', 'choice'
  label: string; // shown in the palette
  icon?: string; // falls back to the type's icon
  config?: Record<string, unknown>; // shallow-merged over def.defaultConfig
}

// `any` so forms typed against a concrete config fit one registry field (see defineForm).
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- forms are typed against their own config shape
export interface ConfigFormProps<C = any> {
  nodeId: string;
  config: C; // parsed by def.configSchema, so always shape-valid
  issues: ValidationIssue[]; // this node's issues
  onChange(patch: Partial<C>): void; // a key set to undefined is removed
}

export interface EditorNodeType {
  def: NodeTypeDef; // from src/schema, the single source of truth
  component: ComponentType<NodeProps<WorkflowFlowNode>>;
  icon: string; // short glyph shown in the header and palette
  category: NodeCategory;
  summary(config: unknown): string; // one line under the header, '' if nothing to show
  form?: ComponentType<ConfigFormProps>; // omitted → the JSON fallback
  variants?: PaletteVariant[]; // absent → one palette entry: def.label, def.defaultConfig
}

export interface AnnotationFormProps {
  annotation: EditorAnnotation;
  onChange(patch: AnnotationPatch): void;
}

/** A note or group. Not an `EditorNodeType`: it has no ports, config schema or outputs, and it is never a workflow node. */
export interface AnnotationType {
  kind: EditorAnnotation['kind'];
  label: string;
  icon: string;
  component: ComponentType<NodeProps<AnnotationFlowNode>>;
  form: ComponentType<AnnotationFormProps>;
  /** Listed in the palette. Groups are made from a selection instead. */
  palette: boolean;
}

export interface Registry {
  get(type: string): EditorNodeType | undefined;
  list(): EditorNodeType[]; // registration order
  annotations(): AnnotationType[];
  getAnnotation(kind: string): AnnotationType | undefined;
  nodeTypes: NodeTypes; // stable identity (workflow nodes and annotations)
  fallback: ComponentType<NodeProps<WorkflowFlowNode>>;
}
