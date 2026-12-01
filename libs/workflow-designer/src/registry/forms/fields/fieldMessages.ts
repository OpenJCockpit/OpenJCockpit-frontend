import type { TFunction } from '@openjcockpit/i18n';
import type { ValidationIssue } from '@openjcockpit/workflow-designer-core';
import { issueMessage } from '../../../messages';
import { issuesAt } from '../issuesAt';

const NO_ISSUES: ValidationIssue[] = [];

/** Messages for `path`, plus an optional local error. */
export function fieldMessages(
  t: TFunction<'workflowDesigner'>,
  issues: ValidationIssue[] | undefined,
  path: string | undefined,
  error?: string,
): string[] {
  const fromIssues =
    path === undefined ? [] : issuesAt(issues ?? NO_ISSUES, path).map((i) => issueMessage(t, i));
  return error ? [error, ...fromIssues] : fromIssues;
}
