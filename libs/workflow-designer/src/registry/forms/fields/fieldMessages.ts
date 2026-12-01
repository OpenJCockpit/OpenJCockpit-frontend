import type { ValidationIssue } from '@openjcockpit/workflow-designer-core';
import { issuesAt } from '../issuesAt';

const NO_ISSUES: ValidationIssue[] = [];

/** Messages for `path`, plus an optional local error. */
export function fieldMessages(
  issues: ValidationIssue[] | undefined,
  path: string | undefined,
  error?: string,
): string[] {
  const fromIssues =
    path === undefined ? [] : issuesAt(issues ?? NO_ISSUES, path).map((i) => i.message);
  return error ? [error, ...fromIssues] : fromIssues;
}
