import { z } from 'zod';

import { builtInNodeTypes, LATEST_SCHEMA_VERSION, NodeSchema, WorkflowSchema } from '../schema';

/** A JSON Schema document (draft 2020-12), loosely typed since its shape is generated, not authored. */
export type JsonSchema = Record<string, unknown>;

/**
 * Documents the workflow definition *format*, not any single workflow's validity. It can express
 * "is this a well-formed node of a known type", not reachability, upstream-reference resolution, or
 * any other cross-node rule — those stay Zod- and TypeScript-only, same as `validate.ts` today.
 */
const SCHEMA_DESCRIPTION =
  'Schema for the workflow-graph-designer definition format: describes whether a document is well-formed, not whether the workflow it describes is valid to run (reachability, reference resolution, and other cross-node rules are not expressible here).';

/**
 * Builds the workflow definition's JSON Schema once, from the same Zod schemas the app validates
 * against, so it can never drift from what the app actually accepts. Not a function of the open
 * workflow — pass nothing.
 */
export function workflowJsonSchema(): JsonSchema {
  const builtInTypeNames = Object.keys(builtInNodeTypes);

  // One typed branch per built-in type, narrowing `type` to its literal and `config` to its schema;
  // the plain `NodeSchema` (type: string, config: unknown record) is kept last so a genuinely unknown
  // type still round-trips (workflow-schema.md's "unknown types must round-trip unchanged").
  const typedNodeSchemas = builtInTypeNames.map((type) =>
    NodeSchema.extend({ type: z.literal(type), config: builtInNodeTypes[type]!.configSchema }),
  );
  const nodeUnion = z.union([...typedNodeSchemas, NodeSchema]);

  const TypedWorkflowSchema = WorkflowSchema.extend({ nodes: z.array(nodeUnion) });

  // `io: 'input'` — describe what a `.workflow.json` file may omit (schema-defaulted fields like
  // `settings`, `variables`, `annotations`, `join`), not the always-populated in-memory shape the app
  // works with after `WorkflowSchema.parse` fills those defaults in.
  const raw = z.toJSONSchema(TypedWorkflowSchema, {
    target: 'draft-2020-12',
    io: 'input',
  }) as JsonSchema;

  // z.union compiles to `anyOf`; switch it to `oneOf` so a validator (e.g. ajv) rejects a node whose
  // `config` doesn't match its declared `type` instead of silently also matching the generic fallback
  // branch. `anyOf` alone would let a malformed `llm` node pass by matching the fallback branch, which
  // accepts any `config` shape.
  const properties = raw.properties as { nodes: JsonSchema };
  const items = properties.nodes.items as JsonSchema;
  const branches = items.anyOf as JsonSchema[];
  delete items.anyOf;
  items.oneOf = branches;

  // Make the branches genuinely disjoint by construction: the fallback branch (last; the only one
  // whose `type` property has no `const`) excludes every known type name, so a node whose `type` is a
  // built-in name can only ever match its own typed branch, never both.
  const fallback = branches[branches.length - 1]!;
  const fallbackType = (fallback.properties as JsonSchema).type as JsonSchema;
  fallbackType.not = { enum: builtInTypeNames };

  raw.$id = `https://workflow-graph-designer.local/schema/v${LATEST_SCHEMA_VERSION}.json`;
  raw.title = `Workflow definition v${LATEST_SCHEMA_VERSION}`;
  raw.description = SCHEMA_DESCRIPTION;

  return raw;
}
