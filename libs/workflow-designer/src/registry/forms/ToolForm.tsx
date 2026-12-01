import { useHostCatalog } from '../../catalog';
import { defineForm } from './defineForm';
import { KeyValueField, SelectField } from './fields';
import type { ConfigFormProps } from '../types';
import styles from './forms.module.scss';

type ToolConfig = { tool: string; arguments: Record<string, string> };

function ToolFormImpl({ config, issues, onChange }: ConfigFormProps<ToolConfig>) {
  const { skills } = useHostCatalog();
  const selected = skills.find((s) => s.id === config.tool);

  return (
    <>
      <SelectField
        label="Tool"
        path="tool"
        issues={issues}
        value={config.tool}
        options={skills.map((s) => ({ value: s.id, label: s.label }))}
        placeholder="Choose a tool…"
        onChange={(tool) => onChange({ tool })}
      />
      {selected?.description && <p className={styles.hint}>{selected.description}</p>}
      <KeyValueField
        label="Arguments"
        path="arguments"
        issues={issues}
        value={config.arguments}
        onChange={(next) => onChange({ arguments: next })}
      />
    </>
  );
}

export const ToolForm = defineForm<ToolConfig>(ToolFormImpl);
