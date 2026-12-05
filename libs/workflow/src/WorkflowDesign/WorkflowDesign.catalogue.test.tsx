import { act, screen, within } from '@testing-library/react';
import { render } from '../testUtils/render';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkflowDesign } from './WorkflowDesign';
import { withQueryClient } from '../testUtils/queryClient';
import * as linkable from '../linkableAgents';
import * as workflowApi from '@openjcockpit/api';
import type { WorkflowDefinition } from '@openjcockpit/api';

// The designer and overview load linkable agents from the agent catalog; these tests stub that
// catalog with agent-definition fixtures (ids act as agent references).
vi.mock('../linkableAgents', async () => {
  const actual = await vi.importActual<typeof import('../linkableAgents')>('../linkableAgents');
  return { ...actual, fetchLinkableAgents: vi.fn(), loadLinkableAgents: vi.fn() };
});

vi.mock('@openjcockpit/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@openjcockpit/api')>();
  return {
    ...actual,
    listWorkflows: vi.fn(),
    createWorkflow: vi.fn(),
    updateWorkflow: vi.fn(),
    deleteWorkflow: vi.fn(),
    listWorkflowGroups: vi.fn(),
    createWorkflowGroup: vi.fn(),
    updateWorkflowGroup: vi.fn(),
    deleteWorkflowGroup: vi.fn(),
    exportWorkflows: vi.fn(),
    importWorkflows: vi.fn(),
    listAgentSpecs: vi.fn(),
    deleteAgentSpec: vi.fn(),
    getAgentCatalog: vi.fn(),
    getProviderAgentCard: vi.fn(),
    getSkillCatalog: vi.fn(),
    createSkillSpec: vi.fn(),
    updateSkillSpec: vi.fn(),
    deleteSkillSpec: vi.fn(),
    generateSkillSpec: vi.fn(),
  };
});

describe('WorkflowsPanel agent catalogue and validation (workflow-designer-pipeline-agents-linkage)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows an explicit error and does not render the Edit/Create form when the agent catalogue fails to load (AC-06)', async () => {
    vi.mocked(workflowApi.listWorkflows).mockResolvedValue([]);
    vi.mocked(workflowApi.listWorkflowGroups).mockResolvedValue([]);
    vi.mocked(linkable.fetchLinkableAgents).mockRejectedValue(
      new Error('Failed to load agent definitions: 500'),
    );
    await act(async () => {
      render(withQueryClient(<WorkflowDesign />));
    });

    const alert = await screen.findByText('Failed to load agent definitions: 500');
    expect(alert).toHaveAttribute('role', 'alert');

    await act(async () => {
      screen.getByText('+ New workflow').click();
    });
    expect(screen.queryByRole('heading', { name: 'New workflow' })).not.toBeInTheDocument();
  });

  it('does not suppress the Edit form when the catalogue resolves successfully but empty (Q-L1)', async () => {
    const workflow: WorkflowDefinition = {
      id: 'wf-empty-catalogue',
      name: 'Empty catalogue workflow',
      projectName: 'Test Project',
      description: '',
      agentIds: [],
      subagentNames: [],
      skillNames: [],
      mcpTools: [],
      status: 'ACTIVE',
    };
    vi.mocked(workflowApi.listWorkflows).mockResolvedValue([workflow]);
    vi.mocked(workflowApi.listWorkflowGroups).mockResolvedValue([]);
    vi.mocked(linkable.fetchLinkableAgents).mockResolvedValue([]);
    await act(async () => {
      render(withQueryClient(<WorkflowDesign />));
    });
    await screen.findByText('Empty catalogue workflow');

    await act(async () => {
      within(screen.getByText('Empty catalogue workflow').closest('tr')!)
        .getByLabelText('Edit')
        .click();
    });

    expect(screen.getByText('Edit workflow')).toBeInTheDocument();
  });
});
