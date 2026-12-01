import { useHostCatalog } from '../../catalog';
import { defineForm } from './defineForm';
import { CheckboxField, NumberField, SelectField, TemplatedInput } from './fields';
import type { ConfigFormProps } from '../types';
import styles from './forms.module.scss';

type AgentConfig = {
  agentRef: string;
  prompt: string;
  tools: string[];
  maxSteps: number;
};

function AgentFormImpl({ config, issues, onChange }: ConfigFormProps<AgentConfig>) {
  const { agents, skills } = useHostCatalog();
  const knownSkills = new Set(skills.map((s) => s.id));
  const skillChoices = [
    ...skills.map((s) => ({ id: s.id, label: s.label })),
    ...config.tools
      .filter((id) => !knownSkills.has(id))
      .map((id) => ({ id, label: `${id} (unknown)` })),
  ];
  const toggle = (id: string, on: boolean) =>
    onChange({ tools: on ? [...config.tools, id] : config.tools.filter((t) => t !== id) });

  return (
    <>
      <SelectField
        label="Agent"
        path="agentRef"
        issues={issues}
        value={config.agentRef}
        placeholder="Choose an agent…"
        options={agents.map((a) => ({ value: a.ref, label: a.label }))}
        onChange={(agentRef) => onChange({ agentRef })}
      />
      <TemplatedInput
        multiline
        label="Prompt"
        path="prompt"
        issues={issues}
        value={config.prompt}
        onChange={(prompt) => onChange({ prompt })}
      />
      <div role="group" aria-label="Skills" className={styles.listField}>
        <div className={styles.listTitle}>Skills</div>
        {skillChoices.map((t) => (
          <CheckboxField
            key={t.id}
            label={t.label}
            path="tools"
            issues={[]}
            checked={config.tools.includes(t.id)}
            onChange={(on) => toggle(t.id, on)}
          />
        ))}
      </div>
      <NumberField
        label="Max steps"
        path="maxSteps"
        issues={issues}
        integer
        min={1}
        value={config.maxSteps}
        onChange={(maxSteps) => onChange({ maxSteps })}
      />
    </>
  );
}

export const AgentForm = defineForm<AgentConfig>(AgentFormImpl);
