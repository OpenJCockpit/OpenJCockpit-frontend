import { z } from 'zod';

import { defineNodeType, IN_PORT, OUT_PORT, type NodeIssue, type TemplatedField } from './types';

const configSchema = z.object({
  provider: z.string(),
  model: z.string(),
  systemPrompt: z.string().optional(), // templated
  prompt: z.string(), // templated
  temperature: z.number().optional(),
  maxTokens: z.number().optional(),
  outputSchema: z.unknown().optional(), // JSON Schema for structured output
});

export const llmType = defineNodeType({
  type: 'llm',
  label: 'LLM',
  configSchema,
  defaultConfig: { provider: 'anthropic', model: 'claude-sonnet-5', prompt: '' },
  ports: (config) => [
    IN_PORT,
    config.outputSchema != null ? OUT_PORT : { ...OUT_PORT, dataType: 'string' },
  ],
  templatedFields(config) {
    const fields: TemplatedField[] = [];
    if (config.systemPrompt !== undefined) {
      fields.push({ path: 'systemPrompt', value: config.systemPrompt });
    }
    fields.push({ path: 'prompt', value: config.prompt });
    return fields;
  },
  outputPaths: (config) =>
    config.outputSchema != null ? 'any' : [{ path: 'text', type: 'string' }],
  validate(config) {
    const issues: NodeIssue[] = [];
    if (config.temperature !== undefined && !(config.temperature >= 0 && config.temperature <= 2)) {
      issues.push({
        code: 'llm-temperature',
        message: 'temperature must be between 0 and 2.',
        path: 'temperature',
      });
    }
    if (
      config.maxTokens !== undefined &&
      !(Number.isInteger(config.maxTokens) && config.maxTokens > 0)
    ) {
      issues.push({
        code: 'llm-max-tokens',
        message: 'maxTokens must be a positive integer.',
        path: 'maxTokens',
      });
    }
    return issues;
  },
});
