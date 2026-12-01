import { defineForm } from './defineForm';
import { CheckboxField, ListField, SelectField, TextField } from './fields';
import { nextName, setKey } from './patch';
import type { ConfigFormProps } from '../types';

type FieldType = 'string' | 'number' | 'boolean' | 'json';
type InputConfig = { fields: { name: string; type: FieldType; required?: boolean }[] };

const TYPES: { value: FieldType; label: string }[] = (
  ['string', 'number', 'boolean', 'json'] as const
).map((t) => ({ value: t, label: t }));

function InputFormImpl({ config, issues, onChange }: ConfigFormProps<InputConfig>) {
  return (
    <ListField
      label="Fields"
      path="fields"
      issues={issues}
      itemLabel="Field"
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
            label="Name"
            path={`fields[${i}].name`}
            issues={issues}
            value={f.name}
            onChange={(name) => update({ ...f, name })}
          />
          <SelectField
            label="Type"
            options={TYPES}
            value={f.type}
            onChange={(type) => update({ ...f, type: type as FieldType })}
          />
          <CheckboxField
            label="Required"
            checked={f.required === true}
            onChange={(r) => update(setKey(f, 'required', r ? true : undefined))}
          />
        </>
      )}
    />
  );
}

export const InputForm = defineForm<InputConfig>(InputFormImpl);
