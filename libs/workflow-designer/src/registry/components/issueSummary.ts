import type { ValidationIssue } from '@openjcockpit/workflow-designer-core';

export const BADGE_TOP_N = 5;

export interface IssueSummary {
  errors: number;
  warnings: number;
  level: 'error' | 'warning';
  /** Errors when there are any, else warnings. */
  count: number;
  label: string;
  /** Up to BADGE_TOP_N issues, errors first, otherwise in original order. */
  top: ValidationIssue[];
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Undefined when there are no issues. */
export function summarizeIssues(issues: ValidationIssue[]): IssueSummary | undefined {
  if (issues.length === 0) return undefined;
  const errorIssues = issues.filter((i) => i.level === 'error');
  const warningIssues = issues.filter((i) => i.level !== 'error');
  const errors = errorIssues.length;
  const warnings = warningIssues.length;
  const label = [errors > 0 && plural(errors, 'error'), warnings > 0 && plural(warnings, 'warning')]
    .filter(Boolean)
    .join(', ');
  return {
    errors,
    warnings,
    level: errors > 0 ? 'error' : 'warning',
    count: errors > 0 ? errors : warnings,
    label,
    top: [...errorIssues, ...warningIssues].slice(0, BADGE_TOP_N),
  };
}
