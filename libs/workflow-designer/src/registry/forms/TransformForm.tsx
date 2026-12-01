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

type Field = { name: string; value: string; parseJson?: boolean };
type TransformConfig =
  { mode: 'fields'; fields: Field[] } | { mode: 'code'; code: string; outputSchema?: unknown };

const MODES = [
  { value: 'fields', label: 'Fields' },
  { value: 'code', label: 'Code' },
];

function TransformFormImpl({ config, issues, onChange }: ConfigFormProps<TransformConfig>) {
  const changeMode = (mode: string) => {
    if (mode === 'code') onChange({ mode: 'code', code: '' });
    else onChange({ mode: 'fields', fields: [] });
  };

  return (
    <>
      <SelectField
        label="Mode"
        path="mode"
        issues={issues}
        value={config.mode}
        options={MODES}
        onChange={changeMode}
      />
      {config.mode === 'fields' ? (
        <ListField<Field>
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
            value: '',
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
              <TemplatedInput
                label="Value"
                path={`fields[${i}].value`}
                issues={issues}
                value={f.value}
                onChange={(value) => update({ ...f, value })}
              />
              <CheckboxField
                label="Parse as JSON"
                checked={f.parseJson === true}
                onChange={(checked) => update({ ...f, parseJson: checked ? true : undefined })}
              />
            </>
          )}
        />
      ) : (
        <>
          <TextAreaField
            label="Code"
            path="code"
            issues={issues}
            className={styles.mono}
            spellCheck={false}
            value={config.code}
            onChange={(code) => onChange({ code })}
          />
          <p className={styles.hint}>
            Raw code, not templated — upstream data is bound however the consuming runtime does it.
          </p>
          <JsonField
            label="Output schema"
            path="outputSchema"
            issues={issues}
            hint="Optional JSON Schema documenting the return shape, for readers only."
            value={config.outputSchema}
            onChange={(outputSchema) => onChange({ outputSchema })}
          />
        </>
      )}
    </>
  );
}

export const TransformForm = defineForm<TransformConfig>(TransformFormImpl);
