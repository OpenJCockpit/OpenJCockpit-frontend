import { z } from 'zod';

import { SLUG_PATTERN } from '../ids';
import { defineNodeType, findDuplicates, OUT_PORT, type NodeIssue } from './types';

const configSchema = z.object({
  fields: z.array(
    z.object({
      name: z.string(),
      type: z.enum(['string', 'number', 'boolean', 'json']),
      required: z.boolean().optional(),
    }),
  ),
});

export const inputType = defineNodeType({
  type: 'input',
  label: 'Input',
  configSchema,
  defaultConfig: { fields: [] },
  ports: () => [OUT_PORT],
  templatedFields: () => [],
  outputPaths: (config) => config.fields.map((f) => ({ path: f.name, type: f.type })),
  validate(config) {
    const issues: NodeIssue[] = [];
    config.fields.forEach((f, i) => {
      if (!SLUG_PATTERN.test(f.name)) {
        issues.push({
          code: 'input-field-id',
          message: `Field name "${f.name}" must be a slug.`,
          params: { name: f.name },
          path: `fields[${i}].name`,
        });
      }
    });
    for (const name of findDuplicates(config.fields.map((f) => f.name))) {
      issues.push({
        code: 'input-field-duplicate',
        message: `Duplicate field name "${name}".`,
        params: { name },
        path: 'fields',
      });
    }
    return issues;
  },
});
