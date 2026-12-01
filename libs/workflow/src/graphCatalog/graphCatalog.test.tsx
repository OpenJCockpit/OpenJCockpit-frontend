import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import * as api from '@openjcockpit/api';
import type { AgentCatalog, SkillCatalog } from '@openjcockpit/api';
import { toGraphCatalog } from './graphCatalog';
import { useGraphCatalog } from './useGraphCatalog';

vi.mock('@openjcockpit/api', async (importOriginal) =>
  (await import('../testUtils/mockApi')).automockApiClients(await importOriginal()),
);

const AGENTS: AgentCatalog = {
  local: {
    name: 'Local',
    status: 'OK',
    agents: [
      {
        id: 'triage',
        name: 'Triage',
        description: 'Sorts tickets',
        path: 'triage.md',
        folders: [],
        skills: [],
        tools: [],
        valid: true,
      },
    ],
  },
  providers: [
    {
      name: 'LiteLLM',
      type: 'litellm',
      status: 'OK',
      agents: [{ id: 'x', name: 'qa', streaming: false, skills: [] }],
    },
  ],
};

const SKILLS: SkillCatalog = {
  localSkills: [
    {
      name: 'summarise',
      description: 'Shortens text',
      inputContract: '',
      outputContract: '',
      executionInstructions: '',
      mcpTools: [],
    },
    {
      name: 'bare',
      description: '',
      inputContract: '',
      outputContract: '',
      executionInstructions: '',
      mcpTools: [],
    },
  ],
  externalSkills: [],
  sources: [],
};

describe('toGraphCatalog', () => {
  it('keys agents by workflow reference and skills by name', () => {
    expect(toGraphCatalog(AGENTS, SKILLS)).toEqual({
      agents: [
        { ref: 'local:triage', label: 'Triage', description: 'Sorts tickets' },
        { ref: 'a2a:litellm:qa', label: 'qa' },
      ],
      skills: [
        { id: 'summarise', label: 'summarise', description: 'Shortens text' },
        { id: 'bare', label: 'bare' },
      ],
    });
  });

  it('is empty while the catalogs are missing', () => {
    expect(toGraphCatalog(undefined, undefined)).toEqual({ agents: [], skills: [] });
  });
});

describe('useGraphCatalog', () => {
  it('maps the loaded catalogs', async () => {
    vi.mocked(api.getAgentCatalog).mockResolvedValue(AGENTS);
    vi.mocked(api.getSkillCatalog).mockResolvedValue(SKILLS);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useGraphCatalog(), { wrapper });
    expect(result.current).toEqual({ agents: [], skills: [] });
    await waitFor(() => expect(result.current.agents).toHaveLength(2));
    expect(result.current.skills).toHaveLength(2);
  });
});
