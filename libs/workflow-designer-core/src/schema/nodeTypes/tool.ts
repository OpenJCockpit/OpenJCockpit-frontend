import { z } from 'zod';

import { defineNodeType, IN_PORT, OUT_PORT } from './types';

const configSchema = z.object({
  tool: z.string(), // id from the tool registry
  arguments: z.record(z.string(), z.string()), // each value templated
});

export const toolType = defineNodeType({
  type: 'tool',
  label: 'Tool',
  configSchema,
  defaultConfig: { tool: '', arguments: {} },
  ports: () => [IN_PORT, OUT_PORT],
  templatedFields: (config) =>
    Object.entries(config.arguments).map(([key, value]) => ({ path: `arguments.${key}`, value })),
  outputPaths: () => [{ path: 'result' }], // type omitted: a tool's result shape is arbitrary
});
