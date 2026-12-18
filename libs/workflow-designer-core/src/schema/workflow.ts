import { z } from 'zod';

import { slug } from './ids';

export const LATEST_SCHEMA_VERSION = 2;

export const PortRefSchema = z.object({ node: slug, port: z.string().optional() });

export const EdgeSchema = z.object({
  id: z.string(),
  source: PortRefSchema,
  target: PortRefSchema,
  label: z.string().optional(),
});

export const NodeSchema = z.object({
  id: slug,
  type: z.string(), // validated against the node type registry, not an enum
  label: z.string().optional(),
  join: z.enum(['any', 'all']).default('any'),
  config: z.record(z.string(), z.unknown()), // narrowed by the node type's configSchema
});

export const VariableSchema = z.object({
  name: slug,
  type: z.enum(['string', 'number', 'boolean', 'json']),
  default: z.unknown().optional(),
});

export const ANNOTATION_COLORS = ['yellow', 'blue', 'green', 'pink', 'grey'] as const;
export type AnnotationColor = (typeof ANNOTATION_COLORS)[number];

/** Documentation on the canvas. Never executable, so it lives beside `nodes`, not in it. */
export const AnnotationSchema = z.discriminatedUnion(
  'kind',
  [
    z.object({
      id: slug,
      kind: z.literal('note'),
      text: z.string().default(''),
      color: z.enum(ANNOTATION_COLORS).default('yellow'),
    }),
    z.object({
      id: slug,
      kind: z.literal('group'),
      title: z.string().default('Group'),
      color: z.enum(ANNOTATION_COLORS).default('blue'),
      members: z.array(slug).default([]), // node or note ids
    }),
  ],
  { error: 'Unknown annotation kind: expected "note" or "group".' },
);

const Size = z.object({ w: z.number().positive(), h: z.number().positive() });

export const WorkflowSchema = z.object({
  schemaVersion: z.literal(LATEST_SCHEMA_VERSION),
  id: z.string(),
  name: z.string().min(1),
  description: z.string().optional(),
  settings: z.object({ maxIterations: z.number().int().positive().optional() }).default({}),
  variables: z.array(VariableSchema).default([]),
  nodes: z.array(NodeSchema),
  edges: z.array(EdgeSchema),
  annotations: z.array(AnnotationSchema).default([]),
  ui: z
    .object({
      viewport: z.object({ x: z.number(), y: z.number(), zoom: z.number() }).optional(),
      positions: z.record(z.string(), z.object({ x: z.number(), y: z.number() })).optional(),
      sizes: z.record(z.string(), Size).optional(), // annotations only
    })
    .optional(),
});

export type Workflow = z.infer<typeof WorkflowSchema>;
export type WorkflowNode = z.infer<typeof NodeSchema>;
export type WorkflowEdge = z.infer<typeof EdgeSchema>;
export type Annotation = z.infer<typeof AnnotationSchema>;
export type NoteAnnotation = Extract<Annotation, { kind: 'note' }>;
export type GroupAnnotation = Extract<Annotation, { kind: 'group' }>;
export type PortRef = z.infer<typeof PortRefSchema>;
