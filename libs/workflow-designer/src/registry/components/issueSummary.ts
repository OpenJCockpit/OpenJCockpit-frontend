import type { TFunction } from '@openjcockpit/i18n';
import type { ValidationIssue } from '@openjcockpit/workflow-designer-core';

export const BADGE_TOP_N = 5;

export interface IssueSummary {
  errors: number;
  warnings: number;
  level: 'error' | 'warning';
  /** Errors when there are any, else warnings. */
  count: number;
  /** Up to BADGE_TOP_N issues, errors first, otherwise in original order. */
  top: ValidationIssue[];
}

/** Undefined when there are no issues. */
export function summarizeIssues(issues: ValidationIssue[]): IssueSummary | undefined {
  if (issues.length === 0) return undefined;
  const errorIssues = issues.filter((i) => i.level === 'error');
  const warningIssues = issues.filter((i) => i.level !== 'error');
  const errors = errorIssues.length;
  const warnings = warningIssues.length;
  return {
    errors,
    warnings,
    level: errors > 0 ? 'error' : 'warning',
    count: errors > 0 ? errors : warnings,
    top: [...errorIssues, ...warningIssues].slice(0, BADGE_TOP_N),
  };
}

/** "2 errors, 1 warning": the counts as one accessible label. */
export function issueSummaryLabel(
  { errors, warnings }: Pick<IssueSummary, 'errors' | 'warnings'>,
  t: TFunction<'workflowDesigner'>,
): string {
  return [
    errors > 0 && t('problems.errorCount', { count: errors }),
    warnings > 0 && t('problems.warningCount', { count: warnings }),
  ]
    .filter(Boolean)
    .join(', ');
}
