import { z } from 'zod';

import { getRetrievalSource } from '../retrievalSources';
import { defineNodeType, IN_PORT, OUT_PORT, type NodeIssue, type TemplatedField } from './types';

const configSchema = z.object({
  source: z.string(), // id from the retrieval-source registry
  query: z.string(), // templated
  topK: z.number(),
  filters: z.record(z.string(), z.string()).optional(), // each value templated
  minScore: z.number().optional(),
});

export const retrievalType = defineNodeType({
  type: 'retrieval',
  label: 'Retrieval',
  configSchema,
  defaultConfig: { source: '', query: '', topK: 5 },
  ports: () => [IN_PORT, OUT_PORT],
  templatedFields(config) {
    const fields: TemplatedField[] = [{ path: 'query', value: config.query }];
    for (const [key, value] of Object.entries(config.filters ?? {})) {
      fields.push({ path: `filters.${key}`, value });
    }
    return fields;
  },
  // Per-chunk shape is a source's own business, same precedent as tool.result; not addressable field-by-field.
  outputPaths: () => [{ path: 'results' }],
  validate(config) {
    const issues: NodeIssue[] = [];
    if (!(Number.isInteger(config.topK) && config.topK > 0)) {
      issues.push({
        code: 'retrieval-top-k',
        message: 'topK must be a positive integer.',
        path: 'topK',
      });
    }
    if (config.minScore !== undefined && !(config.minScore >= 0 && config.minScore <= 1)) {
      issues.push({
        code: 'retrieval-min-score',
        message: 'minScore must be between 0 and 1.',
        path: 'minScore',
      });
    }
    if (!getRetrievalSource(config.source)) {
      issues.push({
        code: 'retrieval-unknown-source',
        message: `Unknown retrieval source "${config.source}".`,
        params: { source: config.source },
        path: 'source',
        level: 'warning',
      });
    }
    return issues;
  },
});
