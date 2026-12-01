import { z } from 'zod';

import { defineNodeType, IN_PORT, type TemplatedField } from './types';

const configSchema = z.object({
  value: z.union([z.string(), z.record(z.string(), z.unknown())]), // templated
});

export const outputType = defineNodeType({
  type: 'output',
  label: 'Output',
  configSchema,
  defaultConfig: { value: '' },
  ports: () => [IN_PORT],
  templatedFields({ value }) {
    if (typeof value === 'string') return [{ path: 'value', value }];
    const fields: TemplatedField[] = [];
    for (const [key, v] of Object.entries(value)) {
      if (typeof v === 'string') fields.push({ path: `value.${key}`, value: v });
    }
    return fields;
  },
  outputPaths: () => [],
});
