import { useHostCatalog } from '../../catalog';
import { defineForm } from './defineForm';
import { KeyValueField, SelectField } from './fields';
import type { ConfigFormProps } from '../types';
import styles from './forms.module.scss';
import { useTranslation } from '@openjcockpit/i18n';

type ToolConfig = { tool: string; arguments: Record<string, string> };

function ToolFormImpl({ config, issues, onChange }: ConfigFormProps<ToolConfig>) {
  const { t } = useTranslation('workflowDesigner');
  const { skills } = useHostCatalog();
  const selected = skills.find((s) => s.id === config.tool);

  return (
    <>
      <SelectField
        label={t('toolForm.tool')}
        path="tool"
        issues={issues}
        value={config.tool}
        options={skills.map((s) => ({ value: s.id, label: s.label }))}
        placeholder={t('toolForm.choose')}
        onChange={(tool) => onChange({ tool })}
      />
      {selected?.description && <p className={styles.hint}>{selected.description}</p>}
      <KeyValueField
        label={t('toolForm.arguments')}
        path="arguments"
        issues={issues}
        value={config.arguments}
        onChange={(next) => onChange({ arguments: next })}
      />
    </>
  );
}

export const ToolForm = defineForm<ToolConfig>(ToolFormImpl);
