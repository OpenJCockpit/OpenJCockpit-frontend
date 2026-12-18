import { useState } from 'react';

import { nextName } from '../patch';
import type { FieldProps } from './FieldShell';
import { ListField } from './ListField';
import { TemplatedInput } from './TemplatedInput';
import { TextField } from './TextField';
import { useTranslation } from '@openjcockpit/i18n';

export interface KeyValueFieldProps extends Pick<
  FieldProps,
  'label' | 'path' | 'hint' | 'issues' | 'disabled'
> {
  value: Record<string, string>;
  onChange(value: Record<string, string>): void;
}

type Entry = [string, string];

/** A string→string map as rows. A key edit that would collide with another key is not committed. */
export function KeyValueField({ value, onChange, ...shell }: KeyValueFieldProps) {
  const { t } = useTranslation('workflowDesigner');
  // The typed text of a key that was refused, so the input keeps what the user typed.
  const [refused, setRefused] = useState<{ index: number; text: string }>();
  const entries = Object.entries(value);
  const commit = (next: Entry[]) => onChange(Object.fromEntries(next));

  return (
    <ListField<Entry>
      {...shell}
      items={entries}
      onChange={commit}
      itemLabel="Entry"
      createItem={(items) => [
        nextName(
          'key',
          items.map(([k]) => k),
        ),
        '',
      ]}
      renderItem={([key, val], i, update) => (
        <>
          <TextField
            label={t('forms.key')}
            value={refused?.index === i ? refused.text : key}
            error={refused?.index === i ? 'Duplicate key.' : undefined}
            onChange={(text) => {
              if (entries.some(([k], j) => j !== i && k === text)) {
                setRefused({ index: i, text });
                return;
              }
              setRefused(undefined);
              update([text, val]);
            }}
          />
          <TemplatedInput
            label={t('forms.value')}
            value={val}
            onChange={(text) => update([key, text])}
          />
        </>
      )}
    />
  );
}
