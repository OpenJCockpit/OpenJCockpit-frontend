import { z } from 'zod';

import {
  defineNodeType,
  findDuplicates,
  IN_PORT,
  OUT_PORT,
  type NodeIssue,
  type TemplatedField,
} from './types';

const configSchema = z.object({
  // Reference into the host agent catalog: `local:<name>` or `a2a:<provider>:<name>`. Empty = not chosen yet.
  agentRef: z.string(),
  prompt: z.string(), // templated, the task
  tools: z.array(z.string()), // skill ids from the host skill catalog
  maxSteps: z.number(),
});

export const agentType = defineNodeType({
  type: 'agent',
  label: 'Agent',
  configSchema,
  defaultConfig: {
    agentRef: '',
    prompt: '',
    tools: [],
    maxSteps: 10,
  },
  ports: () => [IN_PORT, { ...OUT_PORT, dataType: 'string' }],
  templatedFields(config) {
    const fields: TemplatedField[] = [];
    fields.push({ path: 'prompt', value: config.prompt });
    return fields;
  },
  outputPaths: () => [{ path: 'text', type: 'string' }],
  validate(config) {
    const issues: NodeIssue[] = [];
    if (config.agentRef.trim() === '') {
      issues.push({
        code: 'agent-ref-missing',
        message: 'Choose an agent.',
        path: 'agentRef',
      });
    }
    if (!(Number.isInteger(config.maxSteps) && config.maxSteps > 0)) {
      issues.push({
        code: 'agent-max-steps',
        message: 'maxSteps must be a positive integer.',
        path: 'maxSteps',
      });
    }
    for (const id of findDuplicates(config.tools)) {
      issues.push({
        code: 'agent-tool-duplicate',
        message: `Duplicate tool "${id}".`,
        params: { id },
        path: 'tools',
      });
    }
    return issues;
  },
});
