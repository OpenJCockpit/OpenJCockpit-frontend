import { defineForm } from './defineForm';
import { SelectField, TemplatedInput } from './fields';
import type { ConfigFormProps } from '../types';
import { useTranslation } from '@openjcockpit/i18n';

type MapConfig = { items: string; concurrency: 'sequential' | 'parallel' };

function MapFormImpl({ config, issues, onChange }: ConfigFormProps<MapConfig>) {
  const { t } = useTranslation('workflowDesigner');
  const concurrency = [
    { value: 'sequential', label: t('hiddenForms.sequential') },
    { value: 'parallel', label: t('hiddenForms.parallel') },
  ];
  return (
    <>
      <TemplatedInput
        label={t('hiddenForms.items')}
        path="items"
        issues={issues}
        hint={t('hiddenForms.itemsHint')}
        value={config.items}
        onChange={(items) => onChange({ items })}
      />
      <SelectField
        label={t('hiddenForms.concurrency')}
        path="concurrency"
        issues={issues}
        value={config.concurrency}
        options={concurrency}
        onChange={(concurrency) =>
          onChange({ concurrency: concurrency as MapConfig['concurrency'] })
        }
      />
    </>
  );
}

export const MapForm = defineForm<MapConfig>(MapFormImpl);
