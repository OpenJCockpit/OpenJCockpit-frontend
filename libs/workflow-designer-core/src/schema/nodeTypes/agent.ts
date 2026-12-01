import { z } from 'zod';

import { getTool } from '../tools';
import {
  defineNodeType,
  findDuplicates,
  IN_PORT,
  OUT_PORT,
  type NodeIssue,
  type TemplatedField,
} from './types';

const configSchema = z.object({
  agentType: z.string().optional(), // id from the agent preset registry; absent = custom
  provider: z.string(),
  model: z.string(),
  systemPrompt: z.string().optional(), // templated
  prompt: z.string(), // templated, the task
  tools: z.array(z.string()), // ids from the tool registry
  maxSteps: z.number(),
});

export const agentType = defineNodeType({
  type: 'agent',
  label: 'Agent',
  configSchema,
  defaultConfig: {
    provider: 'anthropic',
    model: 'claude-sonnet-5',
    prompt: '',
    tools: [],
    maxSteps: 10,
  },
  ports: () => [IN_PORT, { ...OUT_PORT, dataType: 'string' }],
  templatedFields(config) {
    const fields: TemplatedField[] = [];
    if (config.systemPrompt !== undefined) {
      fields.push({ path: 'systemPrompt', value: config.systemPrompt });
    }
    fields.push({ path: 'prompt', value: config.prompt });
    return fields;
  },
  outputPaths: () => [{ path: 'text', type: 'string' }],
  validate(config) {
    const issues: NodeIssue[] = [];
    if (!(Number.isInteger(config.maxSteps) && config.maxSteps > 0)) {
      issues.push({
        code: 'agent-max-steps',
        message: 'maxSteps must be a positive integer.',
        path: 'maxSteps',
      });
    }
    config.tools.forEach((id, i) => {
      if (!getTool(id)) {
        issues.push({
          code: 'agent-unknown-tool',
          message: `Unknown tool "${id}".`,
          path: `tools[${i}]`,
          level: 'warning',
        });
      }
    });
    for (const id of findDuplicates(config.tools)) {
      issues.push({
        code: 'agent-tool-duplicate',
        message: `Duplicate tool "${id}".`,
        path: 'tools',
      });
    }
    return issues;
  },
});
