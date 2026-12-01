export interface AgentPreset {
  id: string;
  label: string;
  description?: string;
  provider: string;
  model: string;
  systemPrompt: string;
  tools: string[];
  maxSteps: number;
}

export const builtInAgents: AgentPreset[] = [
  {
    id: 'researcher',
    label: 'Researcher',
    description: 'Digs through the knowledge base and summarizes findings.',
    provider: 'anthropic',
    model: 'claude-sonnet-5',
    systemPrompt:
      'You are a careful researcher. Search for evidence before answering and cite what you found.',
    tools: ['search_kb'],
    maxSteps: 15,
  },
  {
    id: 'writer',
    label: 'Writer',
    description: 'Drafts and polishes text without external tools.',
    provider: 'anthropic',
    model: 'claude-opus-5-5',
    systemPrompt:
      'You are a skilled writer. Produce clear, well-structured prose in the requested tone.',
    tools: [],
    maxSteps: 5,
  },
  {
    id: 'support',
    label: 'Support agent',
    description: 'Answers customer questions using the knowledge base.',
    provider: 'anthropic',
    model: 'claude-haiku-4-5-20251001',
    systemPrompt:
      'You are a friendly support agent. Answer using the knowledge base and say so when you do not know.',
    tools: ['search_kb'],
    maxSteps: 8,
  },
];

export function getAgent(id: string): AgentPreset | undefined {
  return builtInAgents.find((a) => a.id === id);
}
