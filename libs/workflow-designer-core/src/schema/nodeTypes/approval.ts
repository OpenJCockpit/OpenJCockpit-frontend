import { z } from 'zod';

import { defineNodeType, IN_PORT, type NodeIssue, type TemplatedField } from './types';

const configSchema = z.object({
  prompt: z.string(), // templated
  assignedTo: z.string().optional(), // templated
  timeoutMs: z.number().optional(),
  timeoutBehavior: z.enum(['reject', 'proceed']).optional(), // only meaningful with timeoutMs
});

export const approvalType = defineNodeType({
  type: 'approval',
  label: 'Approval',
  configSchema,
  defaultConfig: { prompt: '' },
  // Exactly one branch fires per run, same invariant condition and jev choice questions already follow.
  // A timeout counts as rejected unless timeoutBehavior is 'proceed' — no separate timeout port.
  ports: () => [
    IN_PORT,
    { id: 'approved', direction: 'out', label: 'approved', branch: true },
    { id: 'rejected', direction: 'out', label: 'rejected', branch: true },
  ],
  templatedFields(config) {
    const fields: TemplatedField[] = [{ path: 'prompt', value: config.prompt }];
    if (config.assignedTo !== undefined) {
      fields.push({ path: 'assignedTo', value: config.assignedTo });
    }
    return fields;
  },
  outputPaths: () => [
    { path: 'decision', type: 'string' },
    { path: 'respondedBy', type: 'string' },
    { path: 'comment', type: 'string' },
  ],
  validate(config) {
    const issues: NodeIssue[] = [];
    if (config.prompt.trim() === '') {
      issues.push({
        code: 'approval-prompt-empty',
        message: 'prompt must not be empty.',
        path: 'prompt',
      });
    }
    if (
      config.timeoutMs !== undefined &&
      !(Number.isInteger(config.timeoutMs) && config.timeoutMs > 0)
    ) {
      issues.push({
        code: 'approval-timeout-ms',
        message: 'timeoutMs must be a positive integer.',
        path: 'timeoutMs',
      });
    }
    if (config.timeoutBehavior !== undefined && config.timeoutMs === undefined) {
      issues.push({
        code: 'approval-timeout-behavior-unused',
        message: 'timeoutBehavior has no effect without timeoutMs.',
        path: 'timeoutBehavior',
        level: 'warning',
      });
    }
    return issues;
  },
});
