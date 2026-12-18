import { useId, type ReactNode } from 'react';

import type { ValidationIssue } from '@openjcockpit/workflow-designer-core';
import { fieldMessages } from './fieldMessages';
import styles from '../forms.module.scss';
import { useTranslation } from '@openjcockpit/i18n';

export interface FieldProps {
  label: string;
  path?: string; // config path, for issue lookup
  hint?: ReactNode;
  issues?: ValidationIssue[];
  required?: boolean;
  disabled?: boolean;
}

export function Messages({ id, messages }: { id: string; messages: string[] }) {
  if (messages.length === 0) return null;
  return (
    <div id={id} className={styles.error}>
      {messages.map((m, i) => (
        <div key={i}>{m}</div>
      ))}
    </div>
  );
}

export interface ControlProps {
  id: string;
  'aria-describedby': string | undefined;
  'aria-invalid': true | undefined;
}

/** Label, hint and error text around one control, with the aria wiring. */
export function FieldShell({
  label,
  path,
  hint,
  issues,
  required,
  error,
  children,
}: FieldProps & { error?: string; children: (control: ControlProps) => ReactNode }) {
  const { t } = useTranslation('workflowDesigner');
  const uid = useId();
  const id = `${uid}-control`;
  const hintId = `${uid}-hint`;
  const errorId = `${uid}-error`;
  const messages = fieldMessages(t, issues, path, error);
  const describedBy = [hint ? hintId : '', messages.length > 0 ? errorId : '']
    .filter(Boolean)
    .join(' ');

  return (
    <div className={styles.field}>
      <label htmlFor={id}>
        {label}
        {required && <span aria-hidden="true"> *</span>}
      </label>
      {children({
        id,
        'aria-describedby': describedBy || undefined,
        'aria-invalid': messages.length > 0 ? true : undefined,
      })}
      {hint && (
        <div id={hintId} className={styles.hint}>
          {hint}
        </div>
      )}
      <Messages id={errorId} messages={messages} />
    </div>
  );
}
