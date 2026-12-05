import { describe, expect, it } from 'vitest';
import { linkableAgents } from './linkableAgents';
import type { AgentCatalog } from '@openjcockpit/api';

const CATALOG: AgentCatalog = {
  local: {
    name: 'Local',
    status: 'OK',
    agents: [
      {
        id: 'triage',
        name: 'Triage',
        path: 'support/triage.md',
        folders: ['support'],
        skills: [],
        tools: [],
        valid: true,
      },
      {
        id: 'broken',
        name: 'broken',
        path: 'broken.md',
        folders: [],
        skills: [],
        tools: [],
        valid: false,
      },
    ],
  },
  providers: [
    {
      name: 'LiteLLM',
      type: 'litellm',
      status: 'OK',
      agents: [
        { id: 'x', name: 'qa-engineer', description: 'Tests', streaming: false, skills: [] },
      ],
    },
  ],
};

describe('linkable agents', () => {
  it('maps valid catalog agents to agent references grouped by section', () => {
    const agents = linkableAgents(CATALOG);
    expect(agents.map((a) => [a.id, a.role])).toEqual([
      ['local:triage', 'Local'],
      ['a2a:litellm:qa-engineer', 'LiteLLM'],
    ]);
  });

  it('defaults a missing description to an empty string', () => {
    const catalog: AgentCatalog = {
      local: {
        ...CATALOG.local,
        agents: [{ ...CATALOG.local.agents[0]! }],
      },
      providers: [
        {
          ...CATALOG.providers[0]!,
          agents: [{ id: 'y', name: 'bare', streaming: false, skills: [] }],
        },
      ],
    };
    expect(linkableAgents(catalog).map((a) => a.description)).toEqual(['', '']);
  });
});
