import { z } from 'zod';

import { SLUG_PATTERN } from '../ids';
import { defineNodeType, findDuplicates, IN_PORT, OUT_PORT, type NodeIssue } from './types';

const fieldSchema = z.object({
  name: z.string(), // slug
  value: z.string(), // templated
  parseJson: z.boolean().optional(),
});

const configSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('fields'), fields: z.array(fieldSchema) }),
  z.object({ mode: z.literal('code'), code: z.string(), outputSchema: z.unknown().optional() }), // code: raw, NOT templated
]);

export const transformType = defineNodeType({
  type: 'transform',
  label: 'Transform',
  configSchema,
  defaultConfig: { mode: 'fields', fields: [] },
  ports: () => [IN_PORT, OUT_PORT],
  templatedFields(config) {
    // code mode: code is opaque source text, never interpolated.
    if (config.mode === 'code') return [];
    return config.fields.map((f, i) => ({ path: `fields[${i}].value`, value: f.value }));
  },
  outputPaths(config) {
    // code mode: a hand-written return statement isn't trustworthy against outputSchema at authoring time.
    if (config.mode === 'code') return 'any';
    return config.fields.map((f) =>
      f.parseJson ? { path: f.name } : { path: f.name, type: 'string' as const },
    );
  },
  validate(config) {
    const issues: NodeIssue[] = [];
    if (config.mode === 'fields') {
      config.fields.forEach((f, i) => {
        if (!SLUG_PATTERN.test(f.name)) {
          issues.push({
            code: 'transform-field-id',
            message: `Field name "${f.name}" must be a slug.`,
            params: { name: f.name },
            path: `fields[${i}].name`,
          });
        }
      });
      for (const name of findDuplicates(config.fields.map((f) => f.name))) {
        issues.push({
          code: 'transform-field-duplicate',
          message: `Duplicate field name "${name}".`,
          params: { name },
          path: 'fields',
        });
      }
    } else {
      if (config.code.trim() === '') {
        issues.push({
          code: 'transform-code-empty',
          message: 'code must not be empty.',
          path: 'code',
        });
      }
      if (config.code.includes('{{')) {
        issues.push({
          code: 'transform-code-template-literal',
          message: 'code is not templated; "{{" here is never interpolated.',
          path: 'code',
          level: 'warning',
        });
      }
    }
    return issues;
  },
});
