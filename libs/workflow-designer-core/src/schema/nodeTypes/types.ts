import type { ZodType } from 'zod';

import type { VariableType } from '../variables';

/** Reuses the variable vocabulary: the same four kinds cover a node's declared inputs and outputs. */
export type DataType = VariableType; // 'string' | 'number' | 'boolean' | 'json'

export interface Port {
  id: string; // e.g. 'in', 'out', 'urgency.high'
  direction: 'in' | 'out';
  label?: string; // shown on the handle
  branch?: boolean; // true: exactly one branch port of this node fires per run
  /** The type of the value available when this port fires. Omitted: unconstrained, matches any type. */
  dataType?: DataType;
}

export interface TemplatedField {
  path: string; // location inside config, for error messages, e.g. 'questions[0].instructions'
  value: string;
}

/** One leaf (or namespace) in a node's output shape. */
export interface OutputField {
  path: string; // e.g. 'text', 'urgency.choice'
  /** Omitted for a path whose shape isn't a single scalar (e.g. a namespace) or isn't known precisely enough to check. */
  type?: DataType;
}

export interface NodeIssue {
  /** Short code; the validator reports it as `node.<code>`, or `node.rule` when omitted. */
  code?: string;
  message: string;
  /** Values interpolated into `message`, for translating it from `code`. */
  params?: Record<string, string | number>;
  path?: string;
  level?: 'error' | 'warning'; // default 'error'
}

export interface NodeTypeDef<C = unknown> {
  type: string; // registry key, matches Node.type
  label: string;
  configSchema: ZodType<C>;
  defaultConfig: C;
  ports(config: C): Port[]; // derived from config, may be dynamic
  templatedFields(config: C): TemplatedField[]; // every string that may contain {{ }}
  outputPaths(config: C): OutputField[] | 'any'; // valid dotted paths after the node id, or 'any'
  validate?(config: C): NodeIssue[]; // type-specific rules beyond the schema
}

/** Erases the config type so definitions of different types can share one map. */
export function defineNodeType<C>(def: NodeTypeDef<C>): NodeTypeDef {
  return def;
}

export const IN_PORT: Port = { id: 'in', direction: 'in' };
export const OUT_PORT: Port = { id: 'out', direction: 'out' };

/** Returns the values that occur more than once. */
export function findDuplicates(values: string[]): string[] {
  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const v of values) {
    if (seen.has(v)) dupes.add(v);
    seen.add(v);
  }
  return [...dupes];
}
