export interface ProviderDef {
  id: string;
  label: string;
  models: { id: string; label: string }[];
}

export const builtInProviders: ProviderDef[] = [
  {
    id: 'anthropic',
    label: 'Anthropic',
    models: [
      { id: 'claude-fable-5-1', label: 'Claude Fable 5.1' },
      { id: 'claude-opus-5-5', label: 'Claude Opus 5.5' },
      { id: 'claude-sonnet-5', label: 'Claude Sonnet 5' },
      { id: 'claude-haiku-4-5-20251001', label: 'Claude Haiku 4.5' },
    ],
  },
];

export function getProvider(id: string): ProviderDef | undefined {
  return builtInProviders.find((p) => p.id === id);
}
