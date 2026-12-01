import { useHostCatalog } from '../../catalog';
import { defineForm } from './defineForm';
import { CheckboxField, NumberField, SelectField, TemplatedInput } from './fields';
import type { ConfigFormProps } from '../types';
import styles from './forms.module.scss';
import { useTranslation } from '@openjcockpit/i18n';

type AgentConfig = {
  agentRef: string;
  prompt: string;
  tools: string[];
  maxSteps: number;
};

function AgentFormImpl({ config, issues, onChange }: ConfigFormProps<AgentConfig>) {
  const { t } = useTranslation('workflowDesigner');
  const { agents, skills } = useHostCatalog();
  const knownSkills = new Set(skills.map((s) => s.id));
  const skillChoices = [
    ...skills.map((s) => ({ id: s.id, label: s.label })),
    ...config.tools
      .filter((id) => !knownSkills.has(id))
      .map((id) => ({ id, label: t('forms.unknownRef', { id }) })),
  ];
  const toggle = (id: string, on: boolean) =>
    onChange({ tools: on ? [...config.tools, id] : config.tools.filter((tool) => tool !== id) });

  return (
    <>
      <SelectField
        label={t('agentForm.agent')}
        path="agentRef"
        issues={issues}
        value={config.agentRef}
        placeholder={t('agentForm.choose')}
        options={agents.map((a) => ({ value: a.ref, label: a.label }))}
        onChange={(agentRef) => onChange({ agentRef })}
      />
      <TemplatedInput
        multiline
        label={t('forms.prompt')}
        path="prompt"
        issues={issues}
        value={config.prompt}
        onChange={(prompt) => onChange({ prompt })}
      />
      <div role="group" aria-label={t('agentForm.skills')} className={styles.listField}>
        <div className={styles.listTitle}>{t('agentForm.skills')}</div>
        {skillChoices.map((skill) => (
          <CheckboxField
            key={skill.id}
            label={skill.label}
            path="tools"
            issues={[]}
            checked={config.tools.includes(skill.id)}
            onChange={(on) => toggle(skill.id, on)}
          />
        ))}
      </div>
      <NumberField
        label={t('agentForm.maxSteps')}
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
