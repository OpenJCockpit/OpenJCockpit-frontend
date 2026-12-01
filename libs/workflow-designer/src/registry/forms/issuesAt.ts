import type { ValidationIssue } from '@openjcockpit/workflow-designer-core';

/** Issues whose `path` is exactly `path`. Issues without a path never match. */
export function issuesAt(issues: ValidationIssue[], path: string): ValidationIssue[] {
  return issues.filter((i) => i.path === path);
}
