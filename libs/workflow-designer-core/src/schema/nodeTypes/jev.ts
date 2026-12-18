import { z } from 'zod';

import { SLUG_PATTERN } from '../ids';
import {
  defineNodeType,
  findDuplicates,
  IN_PORT,
  OUT_PORT,
  type DataType,
  type NodeIssue,
  type OutputField,
  type Port,
  type TemplatedField,
} from './types';

// TODO: verify against official docs. This shape is a best guess from a blog post, including the
// provisional `score` criteria (`scale`).
const configSchema = z.object({
  model: z.string(),
  state: z.string(), // templated
  questions: z.array(
    z.object({
      id: z.string(),
      type: z.enum(['choice', 'noul', 'score']),
      instructions: z.string(), // templated
      criteria: z
        .object({
          options: z
            .array(
              z.object({ id: z.string(), label: z.string(), description: z.string().optional() }),
            )
            .optional(),
          scale: z.array(z.object({ id: z.string(), label: z.string() })).optional(),
        })
        .optional(),
    }),
  ),
});

type JevConfig = z.infer<typeof configSchema>;

export const jevType = defineNodeType<JevConfig>({
  type: 'jev',
  label: 'JEV',
  configSchema,
  defaultConfig: { model: 'jev-latest', state: '', questions: [] },
  ports(config) {
    const ports: Port[] = [IN_PORT, OUT_PORT];
    for (const q of config.questions) {
      if (q.type !== 'choice') continue;
      for (const o of q.criteria?.options ?? []) {
        ports.push({
          id: `${q.id}.${o.id}`,
          direction: 'out',
          label: `${q.id}: ${o.label}`,
          branch: true,
        });
      }
    }
    return ports;
  },
  templatedFields(config) {
    const fields: TemplatedField[] = [{ path: 'state', value: config.state }];
    config.questions.forEach((q, i) =>
      fields.push({ path: `questions[${i}].instructions`, value: q.instructions }),
    );
    return fields;
  },
  outputPaths(config) {
    const paths: OutputField[] = [];
    for (const q of config.questions) {
      const type: DataType = q.type === 'noul' ? 'number' : 'string'; // choice, score
      paths.push(
        { path: `${q.id}.${q.type}`, type },
        { path: `${q.id}.confidence`, type: 'number' },
        { path: `${q.id}.probabilities` }, // shape isn't nailed down; see the TODO above
      );
    }
    return paths;
  },
  validate(config) {
    const issues: NodeIssue[] = [];
    if (config.state.trim() === '') {
      issues.push({ code: 'jev-state', message: 'state must not be empty.', path: 'state' });
    }
    config.questions.forEach((q, i) => {
      if (!SLUG_PATTERN.test(q.id)) {
        issues.push({
          code: 'jev-question-id',
          message: `Question id "${q.id}" must be a slug.`,
          params: { id: q.id },
          path: `questions[${i}].id`,
        });
      }
      if (q.type !== 'choice') return;
      const options = q.criteria?.options ?? [];
      const at = `questions[${i}].criteria.options`;
      if (options.length < 2) {
        issues.push({
          code: 'jev-options',
          message: `Choice question "${q.id}" needs at least 2 options.`,
          params: { id: q.id },
          path: at,
        });
      }
      for (const id of findDuplicates(options.map((o) => o.id))) {
        issues.push({
          code: 'jev-option-duplicate',
          message: `Duplicate option id "${id}" in "${q.id}".`,
          params: { id, question: q.id },
          path: at,
        });
      }
    });
    for (const id of findDuplicates(config.questions.map((q) => q.id))) {
      issues.push({
        code: 'jev-question-duplicate',
        message: `Duplicate question id "${id}".`,
        params: { id },
        path: 'questions',
      });
    }
    return issues;
  },
});
