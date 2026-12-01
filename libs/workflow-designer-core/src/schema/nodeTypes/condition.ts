import { z } from 'zod';

import { SLUG_PATTERN } from '../ids';
import {
  defineNodeType,
  findDuplicates,
  IN_PORT,
  type NodeIssue,
  type TemplatedField,
} from './types';

const configSchema = z.object({
  branches: z.array(
    z.object({
      id: z.string(),
      when: z.string().optional(), // templated
      else: z.boolean().optional(),
    }),
  ),
});

// Longest operators first so `>=` isn't read as `>`. `contains` must be a whole word.
const OPERATOR = />=|<=|==|!=|>|<|\bcontains\b/g;

/** Without an operator there are no operands; with one, both sides are present (possibly empty, which is a `problem`). */
export type Comparison =
  | { problem: string; operator?: undefined; left?: undefined; right?: undefined }
  | { problem?: string; operator: string; left: string; right: string };

/**
 * Checks that `when` is exactly one comparison with a non-empty operand on each side, and returns the
 * parsed pieces (trimmed, with references intact) so callers beyond `validate()` (the `ref.type-mismatch`
 * rule in `validate.ts`) don't need to reimplement the split.
 */
export function parseComparison(when: string): Comparison {
  // Mask references (same length, so positions still line up with `when`) so their contents can't be
  // mistaken for operators.
  const masked = when.replace(/\{\{[^}]*\}\}/g, (m) => '\u0000'.repeat(m.length));
  const matches = [...masked.matchAll(OPERATOR)];
  if (matches.length === 0) return { problem: 'when must contain a comparison operator.' };
  if (matches.length > 1) return { problem: 'when must contain exactly one comparison operator.' };
  const match = matches[0]!;
  const at = match.index;
  const operator = match[0];
  const left = when.slice(0, at).trim();
  const right = when.slice(at + operator.length).trim();
  if (left === '' || right === '') {
    return { problem: 'both sides of the comparison must be non-empty.', operator, left, right };
  }
  return { operator, left, right };
}

/** Checks that `when` is exactly one comparison with a non-empty operand on each side. */
export function checkComparison(when: string): string | undefined {
  return parseComparison(when).problem;
}

export const conditionType = defineNodeType({
  type: 'condition',
  label: 'Condition',
  configSchema,
  defaultConfig: {
    branches: [
      { id: 'branch1', when: '' },
      { id: 'else', else: true },
    ],
  },
  ports: (config) => [
    IN_PORT,
    ...config.branches.map((b) => ({
      id: b.id,
      direction: 'out' as const,
      label: b.id,
      branch: true,
    })),
  ],
  templatedFields(config) {
    const fields: TemplatedField[] = [];
    config.branches.forEach((b, i) => {
      if (b.when !== undefined) fields.push({ path: `branches[${i}].when`, value: b.when });
    });
    return fields;
  },
  outputPaths: () => [{ path: 'branch', type: 'string' }],
  validate(config) {
    const issues: NodeIssue[] = [];
    config.branches.forEach((b, i) => {
      if (!SLUG_PATTERN.test(b.id)) {
        issues.push({
          code: 'condition-branch-id',
          message: `Branch id "${b.id}" must be a slug.`,
          params: { id: b.id },
          path: `branches[${i}].id`,
        });
      }
      if (!b.else) {
        const problem = checkComparison(b.when ?? '');
        if (problem) {
          issues.push({ code: 'condition-when', message: problem, path: `branches[${i}].when` });
        }
      }
    });
    for (const id of findDuplicates(config.branches.map((b) => b.id))) {
      issues.push({
        code: 'condition-branch-duplicate',
        message: `Duplicate branch id "${id}".`,
        params: { id },
        path: 'branches',
      });
    }
    const elseIndexes = config.branches.flatMap((b, i) => (b.else ? [i] : []));
    if (elseIndexes.length > 1) {
      issues.push({
        code: 'condition-else-count',
        message: 'At most one else branch is allowed.',
        path: 'branches',
      });
    } else if (elseIndexes.length === 1 && elseIndexes[0] !== config.branches.length - 1) {
      issues.push({
        code: 'condition-else-last',
        message: 'The else branch must be last.',
        path: `branches[${elseIndexes[0]}]`,
      });
    }
    return issues;
  },
});
