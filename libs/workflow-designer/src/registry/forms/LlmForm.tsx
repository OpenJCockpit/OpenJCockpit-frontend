import { builtInProviders, getProvider } from '../providers';
import { defineForm } from './defineForm';
import { JsonField, NumberField, SelectField, TemplatedInput, TextField } from './fields';
import type { ConfigFormProps } from '../types';

type LlmConfig = {
  provider: string;
  model: string;
  systemPrompt?: string;
  prompt: string;
  temperature?: number;
  maxTokens?: number;
  outputSchema?: unknown;
};

const PROVIDERS = builtInProviders.map((p) => ({ value: p.id, label: p.label }));

function LlmFormImpl({ config, issues, onChange }: ConfigFormProps<LlmConfig>) {
  const provider = getProvider(config.provider);
  return (
    <>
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
      <NumberField
        label="Temperature"
        path="temperature"
        issues={issues}
        min={0}
        max={2}
        step={0.1}
        value={config.temperature}
        onChange={(temperature) => onChange({ temperature })}
      />
      <NumberField
        label="Max tokens"
        path="maxTokens"
        issues={issues}
        integer
        min={1}
        value={config.maxTokens}
        onChange={(maxTokens) => onChange({ maxTokens })}
      />
      <JsonField
        label="Output schema"
        path="outputSchema"
        issues={issues}
        hint="A JSON Schema. When set, downstream nodes may reference any field of the result."
        value={config.outputSchema}
        onChange={(outputSchema) => onChange({ outputSchema })}
      />
    </>
  );
}

export const LlmForm = defineForm<LlmConfig>(LlmFormImpl);
