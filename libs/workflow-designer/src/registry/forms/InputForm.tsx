import { defineForm } from './defineForm';
import { CheckboxField, ListField, SelectField, TextField } from './fields';
import { nextName, setKey } from './patch';
import type { ConfigFormProps } from '../types';
import { useTranslation } from '@openjcockpit/i18n';

type FieldType = 'string' | 'number' | 'boolean' | 'json';
type InputConfig = { fields: { name: string; type: FieldType; required?: boolean }[] };

const TYPES: { value: FieldType; label: string }[] = (
  ['string', 'number', 'boolean', 'json'] as const
).map((t) => ({ value: t, label: t }));

function InputFormImpl({ config, issues, onChange }: ConfigFormProps<InputConfig>) {
  const { t } = useTranslation('workflowDesigner');
  return (
    <ListField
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
        type: 'string' as const,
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
          <SelectField
            label={t('forms.type')}
            options={TYPES}
            value={f.type}
            onChange={(type) => update({ ...f, type: type as FieldType })}
          />
          <CheckboxField
            label={t('inputForm.required')}
            checked={f.required === true}
            onChange={(r) => update(setKey(f, 'required', r ? true : undefined))}
          />
        </>
      )}
    />
  );
}

export const InputForm = defineForm<InputConfig>(InputFormImpl);
