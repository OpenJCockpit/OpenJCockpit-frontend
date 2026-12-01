import { defineForm } from './defineForm';
import {
  CheckboxField,
  JsonField,
  ListField,
  SelectField,
  TemplatedInput,
  TextAreaField,
  TextField,
} from './fields';
import { nextName } from './patch';
import type { ConfigFormProps } from '../types';
import styles from './forms.module.scss';
import { useTranslation } from '@openjcockpit/i18n';

type Field = { name: string; value: string; parseJson?: boolean };
type TransformConfig =
  { mode: 'fields'; fields: Field[] } | { mode: 'code'; code: string; outputSchema?: unknown };

function TransformFormImpl({ config, issues, onChange }: ConfigFormProps<TransformConfig>) {
  const { t } = useTranslation('workflowDesigner');
  const modes = [
    { value: 'fields', label: t('inputForm.fields') },
    { value: 'code', label: t('transformForm.code') },
  ];
  const changeMode = (mode: string) => {
    if (mode === 'code') onChange({ mode: 'code', code: '' });
    else onChange({ mode: 'fields', fields: [] });
  };

  return (
    <>
      <SelectField
        label={t('hiddenForms.mode')}
        path="mode"
        issues={issues}
        value={config.mode}
        options={modes}
        onChange={changeMode}
      />
      {config.mode === 'fields' ? (
        <ListField<Field>
          label={t('inputForm.fields')}
          path="fields"
          issues={issues}
          itemLabel={t('inputForm.field')}
          items={config.fields}
          onChange={(fields) => onChange({ fields })}
          createItem={(items) => ({
            name: nextName(
              'field',
              items.map((f) => f.name),
            ),
            value: '',
          })}
          renderItem={(f, i, update) => (
            <>
              <TextField
                label={t('forms.name')}
                path={`fields[${i}].name`}
                issues={issues}
                value={f.name}
                onChange={(name) => update({ ...f, name })}
              />
              <TemplatedInput
                label={t('forms.value')}
                path={`fields[${i}].value`}
                issues={issues}
                value={f.value}
                onChange={(value) => update({ ...f, value })}
              />
              <CheckboxField
                label={t('hiddenForms.parseAsJson')}
                checked={f.parseJson === true}
                onChange={(checked) => update({ ...f, parseJson: checked ? true : undefined })}
              />
            </>
          )}
        />
      ) : (
        <>
          <TextAreaField
            label={t('hiddenForms.code')}
            path="code"
            issues={issues}
            className={styles.mono}
            spellCheck={false}
            value={config.code}
            onChange={(code) => onChange({ code })}
          />
          <p className={styles.hint}>{t('transformForm.codeHint')}</p>
          <JsonField
            label={t('hiddenForms.outputSchema')}
            path="outputSchema"
            issues={issues}
            hint={t('hiddenForms.transformSchemaHint')}
            value={config.outputSchema}
            onChange={(outputSchema) => onChange({ outputSchema })}
          />
        </>
      )}
    </>
  );
}

export const TransformForm = defineForm<TransformConfig>(TransformFormImpl);
