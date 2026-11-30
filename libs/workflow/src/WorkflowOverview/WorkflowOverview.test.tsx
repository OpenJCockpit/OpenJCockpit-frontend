import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clickAsync, renderAsync } from '../testUtils/dom';
import { WorkflowOverview } from './WorkflowOverview';
import * as workflowApi from '@openjcockpit/api';
import type { WorkflowDefinition } from '@openjcockpit/api';
import * as linkable from '../linkableAgents';
import { WORKFLOW, FULL_AGENT_CATALOGUE, mockStartResponse } from '../testUtils/overviewFixtures';

// The designer and overview load linkable agents from the agent catalog; these tests stub that
// catalog with agent-definition fixtures (ids act as agent references).
vi.mock('../linkableAgents', async () => {
  const actual = await vi.importActual<typeof import('../linkableAgents')>('../linkableAgents');
  return { ...actual, fetchLinkableAgents: vi.fn(), loadLinkableAgents: vi.fn() };
});

vi.mock('@openjcockpit/api', async (importOriginal) =>
  (await import('../testUtils/mockApi')).automockApiClients(await importOriginal()),
);

describe('WorkflowOverview', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(workflowApi.getOpaConfig).mockResolvedValue({
      enabled: false,
      baseUrl: '',
      policyPath: '',
      healthPath: '',
      timeoutSeconds: 3,
      failMode: 'FAIL_CLOSED',
      decisionLoggingEnabled: true,
      decisionLogExportEnabled: true,
      environment: '',
      customerLabel: '',
      projectLabel: '',
      hasAuthToken: false,
    });
    vi.mocked(workflowApi.getWorkflowDecisionLogs).mockResolvedValue([]);
    vi.mocked(workflowApi.listWorkflowGroups).mockResolvedValue([
      { id: 'wg-spec-workflow', name: 'Spec-driven development', description: '', projectName: '' },
    ]);
    vi.mocked(linkable.fetchLinkableAgents).mockResolvedValue(FULL_AGENT_CATALOGUE);
  });

  it('renders the workflow list once loaded', async () => {
    vi.mocked(workflowApi.listWorkflows).mockResolvedValue([WORKFLOW]);

    await renderAsync(<WorkflowOverview project={null} />);

    expect(await screen.findByText('Customer Onboarding')).toBeInTheDocument();
    expect(screen.queryByText('wf-1')).not.toBeInTheDocument();
  });

  it('shows workflows from a global group for every project so they can be started manually', async () => {
    const globalWorkflow: WorkflowDefinition = {
      ...WORKFLOW,
      id: 'wf-spec-init',
      name: 'Spec folder initialization',
      projectName: '',
      groupId: 'wg-spec-workflow',
    };
    vi.mocked(workflowApi.listWorkflows).mockResolvedValue([WORKFLOW, globalWorkflow]);

    await renderAsync(
      <WorkflowOverview
        project={{
          id: 'p1',
          name: 'Completely Different Project',
          active: 1,
          newProject: 0,
          gitStatus: 'ACCESSIBLE',
          createdAt: '2026-01-01T00:00:00Z',
          updatedAt: '2026-01-01T00:00:00Z',
        }}
      />,
    );

    expect(await screen.findByText('Spec folder initialization')).toBeInTheDocument();
    expect(screen.queryByText('Customer Onboarding')).not.toBeInTheDocument();
    expect(screen.getByText('Start')).toBeInTheDocument();
  });

  it('does not call startWorkflow before the Start button is clicked', async () => {
    vi.mocked(workflowApi.listWorkflows).mockResolvedValue([WORKFLOW]);

    await renderAsync(<WorkflowOverview project={null} />);
    await screen.findByText('Customer Onboarding');

    expect(workflowApi.startWorkflow).not.toHaveBeenCalled();
  });

  it('calls startWorkflow when the Start button is clicked', async () => {
    vi.mocked(workflowApi.listWorkflows).mockResolvedValue([WORKFLOW]);
    mockStartResponse('wf-1', 'run-1', 'RUNNING', 'started');

    await renderAsync(<WorkflowOverview project={null} />);
    await screen.findByText('Customer Onboarding');

    await clickAsync(screen.getByText('Start'));

    await waitFor(() => {
      expect(workflowApi.startWorkflow).toHaveBeenCalledWith('wf-1', {});
    });
  });

  it('sends the selected project with the start so ai-control can prepare a git workspace', async () => {
    vi.mocked(workflowApi.listWorkflows).mockResolvedValue([WORKFLOW]);
    mockStartResponse('wf-1', 'run-1', 'RUNNING', 'started');

    await renderAsync(
      <WorkflowOverview
        project={{
          id: 'p1',
          name: WORKFLOW.projectName,
          gitUrl: 'https://github.com/org/repo.git',
          active: 1,
          newProject: 0,
          gitStatus: 'ACCESSIBLE',
          createdAt: '2026-01-01T00:00:00Z',
          updatedAt: '2026-01-01T00:00:00Z',
        }}
      />,
    );
    await screen.findByText('Customer Onboarding');

    await clickAsync(screen.getByText('Start'));

    await waitFor(() => {
      expect(workflowApi.startWorkflow).toHaveBeenCalledWith('wf-1', {
        repositoryUrl: 'https://github.com/org/repo.git',
        projectId: 'p1',
      });
    });
  });

  it('asks for a prompt in a themed dialog when the workflow requires one', async () => {
    const promptWorkflow: WorkflowDefinition = {
      ...WORKFLOW,
      id: 'wf-spec-create',
      name: 'Create spec from prompt (RAG)',
      promptRequired: true,
    };
    vi.mocked(workflowApi.listWorkflows).mockResolvedValue([promptWorkflow]);
    mockStartResponse('wf-spec-create', 'run-9', 'RUNNING', 'started');

    await renderAsync(<WorkflowOverview project={null} />);
    await screen.findByText('Create spec from prompt (RAG)');

    await clickAsync(screen.getByText('Start'));

    expect(workflowApi.startWorkflow).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');

    fireEvent.change(screen.getByLabelText('Prompt'), {
      target: { value: 'Create a small spec for login' },
    });
    await clickAsync(screen.getByText('Start with prompt'));

    await waitFor(() => {
      expect(workflowApi.startWorkflow).toHaveBeenCalledWith('wf-spec-create', {
        prompt: 'Create a small spec for login',
      });
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('closes the prompt dialog without starting when cancelled', async () => {
    const promptWorkflow: WorkflowDefinition = {
      ...WORKFLOW,
      id: 'wf-spec-create',
      name: 'Create spec from prompt (RAG)',
      promptRequired: true,
    };
    vi.mocked(workflowApi.listWorkflows).mockResolvedValue([promptWorkflow]);

    await renderAsync(<WorkflowOverview project={null} />);
    await screen.findByText('Create spec from prompt (RAG)');

    await clickAsync(screen.getByText('Start'));
    await clickAsync(screen.getByText('Cancel'));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(workflowApi.startWorkflow).not.toHaveBeenCalled();
  });

  it('shows the server message when a start is refused (409)', async () => {
    vi.mocked(workflowApi.listWorkflows).mockResolvedValue([WORKFLOW]);
    vi.mocked(workflowApi.startWorkflow).mockRejectedValue(
      new Error('A spec queue item is active for this project'),
    );

    await renderAsync(<WorkflowOverview project={null} />);
    await screen.findByText('Customer Onboarding');

    await clickAsync(screen.getByText('Start'));

    expect(
      await screen.findByText('A spec queue item is active for this project'),
    ).toBeInTheDocument();
  });

  it('shows feedback and re-enables the Start button after starting', async () => {
    vi.mocked(workflowApi.listWorkflows).mockResolvedValue([WORKFLOW]);
    mockStartResponse('wf-1', 'run-1', 'RUNNING', 'started');

    await renderAsync(<WorkflowOverview project={null} />);
    await screen.findByText('Customer Onboarding');

    await clickAsync(screen.getByText('Start'));

    await waitFor(() => {
      expect(screen.getByText(/Started — execution run-1/)).toBeInTheDocument();
    });
    expect(screen.getByText('Start')).not.toBeDisabled();
  });

  it('calls onWorkflowStarted with the workflow and execution id after a successful start', async () => {
    vi.mocked(workflowApi.listWorkflows).mockResolvedValue([WORKFLOW]);
    mockStartResponse('wf-1', 'run-1', 'RUNNING', 'started');
    const onWorkflowStarted = vi.fn();

    await renderAsync(<WorkflowOverview project={null} onWorkflowStarted={onWorkflowStarted} />);
    await screen.findByText('Customer Onboarding');

    await clickAsync(screen.getByText('Start'));

    await waitFor(() => {
      expect(onWorkflowStarted).toHaveBeenCalledWith(WORKFLOW, 'run-1');
    });
  });

  it('does not call onWorkflowStarted when the workflow start is blocked', async () => {
    vi.mocked(workflowApi.listWorkflows).mockResolvedValue([WORKFLOW]);
    mockStartResponse('wf-1', '', 'BLOCKED', 'denied');
    const onWorkflowStarted = vi.fn();

    await renderAsync(<WorkflowOverview project={null} onWorkflowStarted={onWorkflowStarted} />);
    await screen.findByText('Customer Onboarding');

    await clickAsync(screen.getByText('Start'));

    await waitFor(() => {
      expect(workflowApi.startWorkflow).toHaveBeenCalled();
    });
    expect(onWorkflowStarted).not.toHaveBeenCalled();
  });

  it('calls onViewExecutionTab with the clicked workflow when "Open Workflow Execution" is clicked', async () => {
    vi.mocked(workflowApi.listWorkflows).mockResolvedValue([WORKFLOW]);
    const onViewExecutionTab = vi.fn();

    await renderAsync(<WorkflowOverview project={null} onViewExecutionTab={onViewExecutionTab} />);
    await screen.findByText('Customer Onboarding');

    await clickAsync(screen.getByText(/Open Workflow Execution/));

    expect(onViewExecutionTab).toHaveBeenCalledTimes(1);
    expect(onViewExecutionTab).toHaveBeenCalledWith(WORKFLOW);
  });

  it('renders the RUNNING workflow status chip with the "active" kind (intentional: unified onto the shared runStatus.ts mapping, which differs from this component\'s old local statusKindFor that used to map RUNNING to "open")', async () => {
    const runningWorkflow: WorkflowDefinition = { ...WORKFLOW, status: 'RUNNING' };
    vi.mocked(workflowApi.listWorkflows).mockResolvedValue([runningWorkflow]);

    await renderAsync(<WorkflowOverview project={null} />);
    await screen.findByText('Customer Onboarding');

    const chip = screen.getByText('Running');
    expect(chip.className).toMatch(/statusChipActive/);
  });

  it('filters workflows by the selected project name', async () => {
    const otherWorkflow: WorkflowDefinition = {
      ...WORKFLOW,
      id: 'wf-2',
      name: 'Other Workflow',
      projectName: 'Other Project',
    };
    vi.mocked(workflowApi.listWorkflows).mockResolvedValue([WORKFLOW, otherWorkflow]);

    await renderAsync(
      <WorkflowOverview
        project={{
          id: 'p1',
          name: 'Noordzee Logistics B.V.',
          active: 1,
          newProject: 0,
          gitStatus: 'ACCESSIBLE',
          createdAt: '',
          updatedAt: '',
        }}
      />,
    );

    expect(await screen.findByText('Customer Onboarding')).toBeInTheDocument();
    expect(screen.queryByText('Other Workflow')).not.toBeInTheDocument();
  });

  it('shows OPA enabled and the last decision summary when decision logs exist', async () => {
    vi.mocked(workflowApi.listWorkflows).mockResolvedValue([WORKFLOW]);
    vi.mocked(workflowApi.getOpaConfig).mockResolvedValue({
      enabled: true,
      baseUrl: 'http://localhost:8181',
      policyPath: '',
      healthPath: '',
      timeoutSeconds: 3,
      failMode: 'FAIL_CLOSED',
      decisionLoggingEnabled: true,
      decisionLogExportEnabled: true,
      environment: '',
      customerLabel: '',
      projectLabel: '',
      hasAuthToken: false,
    });
    vi.mocked(workflowApi.getWorkflowDecisionLogs).mockResolvedValue([
      {
        id: 'd-1',
        workflowId: 'wf-1',
        opaDecisionId: 'opa-decision-1',
        opaDecisionResult: 'ALLOWED',
        requiredApproval: false,
        auditTags: [],
        timestamp: new Date().toISOString(),
        policyUnavailable: false,
      },
      {
        id: 'd-2',
        workflowId: 'wf-1',
        opaDecisionId: 'opa-decision-2',
        opaDecisionResult: 'DENIED',
        requiredApproval: false,
        auditTags: [],
        timestamp: new Date().toISOString(),
        policyUnavailable: false,
      },
    ]);

    await renderAsync(<WorkflowOverview project={null} />);

    expect(await screen.findByText('Enabled')).toBeInTheDocument();
    expect(await screen.findByText(/Last decision: DENIED \(opa-decision-2\)/)).toBeInTheDocument();
    expect(screen.getByText(/Allowed 1 · Denied 1 · Requires approval 0/)).toBeInTheDocument();
  });

  it('shows disabled and no-decisions state when OPA is off', async () => {
    vi.mocked(workflowApi.listWorkflows).mockResolvedValue([WORKFLOW]);

    await renderAsync(<WorkflowOverview project={null} />);

    expect(await screen.findByText('Disabled')).toBeInTheDocument();
    expect(screen.getByText('No decisions recorded yet')).toBeInTheDocument();
  });

  it('exports decision logs as a downloaded JSON file when the export button is clicked', async () => {
    vi.mocked(workflowApi.listWorkflows).mockResolvedValue([WORKFLOW]);
    vi.mocked(workflowApi.getWorkflowDecisionLogs).mockResolvedValue([
      {
        id: 'd-1',
        workflowId: 'wf-1',
        opaDecisionId: 'opa-decision-1',
        opaDecisionResult: 'ALLOWED',
        requiredApproval: false,
        auditTags: [],
        timestamp: new Date().toISOString(),
        policyUnavailable: false,
      },
    ]);
    const clickSpy = vi.fn();
    if (!URL.createObjectURL) URL.createObjectURL = vi.fn();
    if (!URL.revokeObjectURL) URL.revokeObjectURL = vi.fn();
    const createObjectURLSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-url');
    const revokeObjectURLSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const originalCreateElement = document.createElement.bind(document);
    const createElementSpy = vi
      .spyOn(document, 'createElement')
      .mockImplementation((tagName: string) => {
        const el = originalCreateElement(tagName);
        if (tagName === 'a') el.click = clickSpy;
        return el;
      });

    await renderAsync(<WorkflowOverview project={null} />);
    await screen.findByText('Customer Onboarding');

    await clickAsync(screen.getByText('Export decision logs'));

    await waitFor(() => {
      expect(workflowApi.getWorkflowDecisionLogs).toHaveBeenCalledWith('wf-1');
    });
    expect(clickSpy).toHaveBeenCalled();
    expect(createObjectURLSpy).toHaveBeenCalled();
    expect(revokeObjectURLSpy).toHaveBeenCalled();

    createElementSpy.mockRestore();
    createObjectURLSpy.mockRestore();
    revokeObjectURLSpy.mockRestore();
  });

  it('shows an alert with the error message when the workflow list fails to load', async () => {
    vi.mocked(workflowApi.listWorkflows).mockRejectedValue(
      new Error('Workflow storage is unavailable'),
    );

    await renderAsync(<WorkflowOverview project={null} />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Workflow storage is unavailable');
    expect(screen.queryByText(/No workflows defined yet/)).toBeNull();
    expect(screen.queryByText(/Loading workflows/)).toBeNull();
  });

  it('shows the empty state when the workflow list resolves to an empty array', async () => {
    vi.mocked(workflowApi.listWorkflows).mockResolvedValue([]);

    await renderAsync(<WorkflowOverview project={null} />);

    expect(await screen.findByText(/No workflows defined yet/)).toBeInTheDocument();
    expect(screen.queryByText(/Workflows could not be loaded/)).toBeNull();
  });

  it('does not show a list error when the workflow list loads successfully', async () => {
    vi.mocked(workflowApi.listWorkflows).mockResolvedValue([WORKFLOW]);

    await renderAsync(<WorkflowOverview project={null} />);

    expect(await screen.findByText('Customer Onboarding')).toBeInTheDocument();
    expect(screen.queryByText(/Workflows could not be loaded/)).toBeNull();
  });

  it('does not show a list error when the decision log fetch fails but the workflow list succeeds', async () => {
    vi.mocked(workflowApi.listWorkflows).mockResolvedValue([WORKFLOW]);
    vi.mocked(workflowApi.getWorkflowDecisionLogs).mockRejectedValue(
      new Error('decision log service down'),
    );

    await renderAsync(<WorkflowOverview project={null} />);

    expect(await screen.findByText('Customer Onboarding')).toBeInTheDocument();
    expect(screen.queryByText(/Workflows could not be loaded/)).toBeNull();
  });

  it('shows feedback on the card when exporting decision logs fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.mocked(workflowApi.listWorkflows).mockResolvedValue([WORKFLOW]);
    vi.mocked(workflowApi.getWorkflowDecisionLogs).mockRejectedValue(new Error('export down'));

    await renderAsync(<WorkflowOverview project={null} />);
    await screen.findByText('Customer Onboarding');
    await clickAsync(screen.getByText('Export decision logs'));

    expect(await screen.findByText('export down')).toBeInTheDocument();
  });

  it('falls back to a generic message when the export failure has no message', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.mocked(workflowApi.listWorkflows).mockResolvedValue([WORKFLOW]);
    vi.mocked(workflowApi.getWorkflowDecisionLogs).mockRejectedValue('nope');

    await renderAsync(<WorkflowOverview project={null} />);
    await screen.findByText('Customer Onboarding');
    await clickAsync(screen.getByText('Export decision logs'));

    expect(await screen.findByText('Failed to export decision logs')).toBeInTheDocument();
  });

  it('leaves the Last execution cell unchanged when a start is BLOCKED (no executionId)', async () => {
    const thatWorkflow: WorkflowDefinition = {
      ...WORKFLOW,
      lastExecutionStatus: 'COMPLETED',
      lastExecutionAt: '2026-01-01T10:00:00.000Z',
    };
    vi.mocked(workflowApi.listWorkflows).mockResolvedValue([thatWorkflow]);
    vi.mocked(workflowApi.startWorkflow).mockResolvedValue({
      workflowId: 'wf-1',
      executionId: null as unknown as string,
      status: 'BLOCKED',
      startedAt: new Date().toISOString(),
      message: 'blocked reason text',
    });

    await renderAsync(<WorkflowOverview project={null} />);
    await screen.findByText('Customer Onboarding');

    await clickAsync(screen.getByText('Start'));

    await waitFor(() => {
      expect(workflowApi.startWorkflow).toHaveBeenCalled();
    });

    expect(screen.getByText('blocked reason text')).toBeInTheDocument();
    const lastExecRow = screen.getByText('Last execution').closest('div')!;
    expect(within(lastExecRow).getByText(/COMPLETED/)).toBeInTheDocument();
    expect(within(lastExecRow).queryByText('BLOCKED')).toBeNull();
  });

  it('shows Never run in the Last execution cell after a BLOCKED start when there was no prior execution', async () => {
    vi.mocked(workflowApi.listWorkflows).mockResolvedValue([WORKFLOW]);
    vi.mocked(workflowApi.startWorkflow).mockResolvedValue({
      workflowId: 'wf-1',
      executionId: null as unknown as string,
      status: 'BLOCKED',
      startedAt: new Date().toISOString(),
      message: 'blocked reason text 2',
    });

    await renderAsync(<WorkflowOverview project={null} />);
    await screen.findByText('Customer Onboarding');

    await clickAsync(screen.getByText('Start'));

    await waitFor(() => {
      expect(workflowApi.startWorkflow).toHaveBeenCalled();
    });

    const lastExecRow = screen.getByText('Last execution').closest('div')!;
    expect(within(lastExecRow).getByText('Never run')).toBeInTheDocument();
  });

  it('still updates the Last execution cell after a successful (non-blocked) start', async () => {
    vi.mocked(workflowApi.listWorkflows).mockResolvedValue([WORKFLOW]);
    vi.mocked(workflowApi.startWorkflow).mockResolvedValue({
      workflowId: 'wf-1',
      executionId: 'run-2',
      status: 'RUNNING',
      startedAt: '2026-02-02T12:00:00.000Z',
      message: 'started',
    });

    await renderAsync(<WorkflowOverview project={null} />);
    await screen.findByText('Customer Onboarding');

    await clickAsync(screen.getByText('Start'));

    await waitFor(() => {
      expect(workflowApi.startWorkflow).toHaveBeenCalled();
    });

    const lastExecRow = screen.getByText('Last execution').closest('div')!;
    expect(within(lastExecRow).getByText(/RUNNING/)).toBeInTheDocument();
  });
});
