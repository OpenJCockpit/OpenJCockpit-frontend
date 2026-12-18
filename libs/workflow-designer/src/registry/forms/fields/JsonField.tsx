import { useEffect, useRef, useState } from 'react';

import { FieldShell, type FieldProps } from './FieldShell';
import styles from '../forms.module.scss';
import { useTranslation } from '@openjcockpit/i18n';

export interface JsonFieldProps extends FieldProps {
  value: unknown;
  onChange(value: unknown): void;
  /** Reject parsed values that fail this check with the given message. */
  validate?(value: unknown): string | undefined;
  rows?: number;
}

const format = (v: unknown) => (v === undefined ? '' : JSON.stringify(v, null, 2));

/** Keeps the typed text locally and commits only valid JSON. An invalid draft is never discarded. */
export function JsonField({
  value,
  onChange,
  validate,
  rows,
  disabled,
  required,
  ...shell
}: JsonFieldProps) {
  const { t } = useTranslation('workflowDesigner');
  const [draft, setDraft] = useState(format(value));
  const [error, setError] = useState<string>();
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current && !error) setDraft(format(value));
  }, [value, error]);

  const handleChange = (text: string) => {
    setDraft(text);
    if (text.trim() === '') {
      setError(undefined);
      onChange(undefined);
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('variables.invalidJson'));
      return;
    }
    const problem = validate?.(parsed);
    if (problem) {
      setError(problem);
      return;
    }
    setError(undefined);
    onChange(parsed);
  };

  return (
    <FieldShell {...shell} required={required} error={error}>
      {(control) => (
        <textarea
          {...control}
          className={styles.mono}
          spellCheck={false}
          rows={rows ?? Math.max(3, Math.min(16, draft.split('\n').length))}
          value={draft}
          disabled={disabled}
          onFocus={() => {
            focused.current = true;
          }}
          onBlur={() => {
            focused.current = false;
          }}
          onChange={(e) => handleChange(e.target.value)}
        />
      )}
    </FieldShell>
  );
}
