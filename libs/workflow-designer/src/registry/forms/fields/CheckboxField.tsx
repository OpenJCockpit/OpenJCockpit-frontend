import { useId } from 'react';

import { fieldMessages } from './fieldMessages';
import { Messages, type FieldProps } from './FieldShell';
import styles from '../forms.module.scss';
import { useTranslation } from '@openjcockpit/i18n';

export interface CheckboxFieldProps extends FieldProps {
  checked: boolean;
  onChange(checked: boolean): void;
}

export function CheckboxField({
  label,
  path,
  hint,
  issues,
  checked,
  onChange,
  disabled,
}: CheckboxFieldProps) {
  const { t } = useTranslation('workflowDesigner');
  const uid = useId();
  const errorId = `${uid}-error`;
  const hintId = `${uid}-hint`;
  const messages = fieldMessages(t, issues, path);
  const describedBy = [hint ? hintId : '', messages.length > 0 ? errorId : '']
    .filter(Boolean)
    .join(' ');
  return (
    <div className={`${styles.field} ${styles.fieldCheckbox}`}>
      <label>
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          aria-invalid={messages.length > 0 ? true : undefined}
          aria-describedby={describedBy || undefined}
          onChange={(e) => onChange(e.target.checked)}
        />{' '}
        {label}
      </label>
      {hint && (
        <div id={hintId} className={styles.hint}>
          {hint}
        </div>
      )}
      <Messages id={errorId} messages={messages} />
    </div>
  );
}
