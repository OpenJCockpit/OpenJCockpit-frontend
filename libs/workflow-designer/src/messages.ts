import type { TFunction } from '@openjcockpit/i18n';
import type { ValidationIssue } from '@openjcockpit/workflow-designer-core';

/**
 * Issue and refusal messages are keyed by stable codes that are only known at runtime, so the
 * typed key check can't follow them. The English text the core produced stays as the fallback
 * for codes without a translation (zod config messages, for one).
 */
type LooseT = (key: string, options: Record<string, unknown>) => string;
const loose = (t: TFunction<'workflowDesigner'>) => t as unknown as LooseT;

/** A validation issue's message in the current language. */
export function issueMessage(t: TFunction<'workflowDesigner'>, issue: ValidationIssue): string {
  const { kind } = issue.params ?? {};
  return loose(t)(`issues.${issue.code}`, {
    ...issue.params,
    context: typeof kind === 'string' ? kind : undefined,
    defaultValue: issue.message,
  });
}

/** Why a connection was refused, in the current language. */
export function connectionMessage(
  t: TFunction<'workflowDesigner'>,
  refusal: { reason?: string; message?: string; params?: Record<string, string> },
): string {
  return loose(t)(`connection.${refusal.reason ?? 'unknown'}`, {
    ...refusal.params,
    context: refusal.params?.kind,
    defaultValue: refusal.message ?? '',
  });
}
