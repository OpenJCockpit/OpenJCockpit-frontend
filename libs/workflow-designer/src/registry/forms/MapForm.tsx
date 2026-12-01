import { defineForm } from './defineForm';
import { SelectField, TemplatedInput } from './fields';
import type { ConfigFormProps } from '../types';

type MapConfig = { items: string; concurrency: 'sequential' | 'parallel' };

const CONCURRENCY = [
  { value: 'sequential', label: 'Sequential' },
  { value: 'parallel', label: 'Parallel' },
];

function MapFormImpl({ config, issues, onChange }: ConfigFormProps<MapConfig>) {
  return (
    <>
      <TemplatedInput
        label="Items"
        path="items"
        issues={issues}
        hint="Must resolve to a JSON array."
        value={config.items}
        onChange={(items) => onChange({ items })}
      />
      <SelectField
        label="Concurrency"
        path="concurrency"
        issues={issues}
        value={config.concurrency}
        options={CONCURRENCY}
        onChange={(concurrency) =>
          onChange({ concurrency: concurrency as MapConfig['concurrency'] })
        }
      />
    </>
  );
}

export const MapForm = defineForm<MapConfig>(MapFormImpl);
