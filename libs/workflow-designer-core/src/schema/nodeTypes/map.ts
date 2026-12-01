import { z } from 'zod';

import { defineNodeType, IN_PORT, type NodeIssue } from './types';

const configSchema = z.object({
  items: z.string(), // templated; must resolve to a JSON array
  concurrency: z.enum(['sequential', 'parallel']),
});

export const mapType = defineNodeType({
  type: 'map',
  label: 'Map',
  configSchema,
  defaultConfig: { items: '', concurrency: 'sequential' },
  // The first built-in type with two `in` ports: `in` starts the iteration, `next` is the loop-back
  // entry point the body wires to. `item` fires once per element, `done` once after the last `next`.
  ports: () => [
    IN_PORT,
    { id: 'next', direction: 'in', label: 'next' },
    { id: 'item', direction: 'out', label: 'item' },
    { id: 'done', direction: 'out', label: 'done' },
  ],
  templatedFields: (config) => [{ path: 'items', value: config.items }],
  // item's shape is whatever the list contains — omitted, same precedent as tool.result.
  outputPaths: () => [{ path: 'item' }, { path: 'index', type: 'number' }],
  validate(config) {
    const issues: NodeIssue[] = [];
    if (config.items.trim() === '') {
      issues.push({ code: 'map-items-empty', message: 'items must not be empty.', path: 'items' });
    }
    return issues;
  },
});
