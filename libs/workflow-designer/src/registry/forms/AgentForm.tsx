import { builtInAgents, getAgent } from '../agents';
import { builtInProviders, getProvider } from '../providers';
import { builtInTools } from '@openjcockpit/workflow-designer-core';
import { defineForm } from './defineForm';
import { CheckboxField, NumberField, SelectField, TemplatedInput, TextField } from './fields';
import type { ConfigFormProps } from '../types';

type AgentConfig = {
  agentType?: string;
  provider: string;
  model: string;
  systemPrompt?: string;
  prompt: string;
  tools: string[];
  maxSteps: number;
};

const PROVIDERS = builtInProviders.map((p) => ({ value: p.id, label: p.label }));

function AgentFormImpl({ config, issues, onChange }: ConfigFormProps<AgentConfig>) {
  const provider = getProvider(config.provider);
  const known = new Set(builtInTools.map((t) => t.id));
  const choices = [
    ...builtInTools.map((t) => ({ id: t.id, label: t.label })),
    ...config.tools.filter((id) => !known.has(id)).map((id) => ({ id, label: `${id} (unknown)` })),
  ];
  const toggle = (id: string, on: boolean) =>
    onChange({ tools: on ? [...config.tools, id] : config.tools.filter((t) => t !== id) });

  const pickAgent = (id: string) => {
    const preset = getAgent(id);
    if (!preset) return onChange({ agentType: undefined });
    onChange({
      agentType: preset.id,
      provider: preset.provider,
      model: preset.model,
      systemPrompt: preset.systemPrompt,
      tools: [...preset.tools],
      maxSteps: preset.maxSteps,
    });
  };

  return (
    <>
      <SelectField
        label="Agent type"
        path="agentType"
        issues={issues}
        value={config.agentType ?? ''}
        placeholder="Custom"
        options={[
          { value: '', label: 'Custom' },
          ...builtInAgents.map((a) => ({ value: a.id, label: a.label })),
        ]}
        onChange={pickAgent}
      />
      <SelectField
        label="Provider"
        path="provider"
        issues={issues}
        value={config.provider}
        options={PROVIDERS}
        onChange={(id) =>
          onChange({ provider: id, model: getProvider(id)?.models[0]?.id ?? config.model })
        }
      />
      {provider ? (
        <SelectField
          label="Model"
          path="model"
          issues={issues}
          value={config.model}
          options={provider.models.map((m) => ({ value: m.id, label: m.label }))}
          onChange={(model) => onChange({ model })}
        />
      ) : (
        <TextField
          label="Model"
          path="model"
          issues={issues}
          value={config.model}
          onChange={(model) => onChange({ model })}
        />
      )}
      <TemplatedInput
        multiline
        label="System prompt"
        path="systemPrompt"
        issues={issues}
        value={config.systemPrompt ?? ''}
        onChange={(v) => onChange({ systemPrompt: v === '' ? undefined : v })}
      />
      <TemplatedInput
        multiline
        label="Prompt"
        path="prompt"
        issues={issues}
        value={config.prompt}
        onChange={(prompt) => onChange({ prompt })}
      />
      <div role="group" aria-label="Tools" className="list-field">
        <div className="list-title">Tools</div>
        {choices.map((t) => (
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
