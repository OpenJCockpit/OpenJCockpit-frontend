import { useId } from 'react';

import { defineForm } from './defineForm';
import { KeyValueField, TemplatedInput } from './fields';
import type { ConfigFormProps } from '../types';
import styles from './forms.module.scss';
import { useTranslation } from '@openjcockpit/i18n';

type OutputConfig = { value: string | Record<string, unknown> };

function OutputFormImpl({ config, issues, onChange }: ConfigFormProps<OutputConfig>) {
  const { t } = useTranslation('workflowDesigner');
  const uid = useId();
  const { value } = config;
  const isText = typeof value === 'string';

  return (
    <>
      <fieldset className={styles.radioGroup}>
        <legend>{t('outputForm.mode')}</legend>
        <label>
          <input
            type="radio"
            name={`${uid}-mode`}
            checked={isText}
            onChange={() => !isText && onChange({ value: '' })}
          />{' '}
          {t('outputForm.text')}
        </label>
        <label>
          <input
            type="radio"
            name={`${uid}-mode`}
            checked={!isText}
            onChange={() => isText && onChange({ value: {} })}
          />{' '}
          {t('outputForm.fields')}
        </label>
      </fieldset>
      {typeof value === 'string' ? (
        <TemplatedInput
          multiline
          label={t('forms.value')}
          path="value"
          issues={issues}
          value={value}
          onChange={(v) => onChange({ value: v })}
        />
      ) : (
        <FieldsMode value={value} issues={issues} onChange={(v) => onChange({ value: v })} />
      )}
    </>
  );
}

function FieldsMode({
  value,
  issues,
  onChange,
}: {
  value: Record<string, unknown>;
  issues: ConfigFormProps['issues'];
  onChange(value: Record<string, unknown>): void;
}) {
  const { t } = useTranslation('workflowDesigner');
  const strings: Record<string, string> = {};
  const others: [string, unknown][] = [];
  for (const [k, v] of Object.entries(value)) {
    if (typeof v === 'string') strings[k] = v;
    else others.push([k, v]);
  }
  return (
    <>
      <KeyValueField
        label={t('outputForm.fields')}
        path="value"
        issues={issues}
        value={strings}
        onChange={(next) => onChange({ ...next, ...Object.fromEntries(others) })}
      />
      {others.length > 0 && (
        <div className={styles.listField}>
          <div className={styles.listTitle}>{t('outputForm.others')}</div>
          {others.map(([k, v]) => (
            <div key={k} className={styles.readonlyRow}>
              <code>
                {k}: {JSON.stringify(v)}
              </code>
              <button
                type="button"
                aria-label={t('outputForm.removeKey', { key: k })}
                onClick={() =>
                  onChange(Object.fromEntries(Object.entries(value).filter(([key]) => key !== k)))
                }
              >
                {t('outputForm.remove')}
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export const OutputForm = defineForm<OutputConfig>(OutputFormImpl);
