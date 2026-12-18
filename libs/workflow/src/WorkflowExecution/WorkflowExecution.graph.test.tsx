import { act, screen, waitFor } from '@testing-library/react';
import { render } from '../testUtils/render';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { withQueryClient } from '../testUtils/queryClient';
import { WorkflowExecution } from './WorkflowExecution';
import * as workflowApi from '@openjcockpit/api';
import { WORKFLOW, runWithStatus, stubExecutionDefaults } from '../testUtils/executionFixtures';

vi.mock('../linkableAgents', async () => {
  const actual = await vi.importActual<typeof import('../linkableAgents')>('../linkableAgents');
  return { ...actual, fetchLinkableAgents: vi.fn(), loadLinkableAgents: vi.fn() };
});

vi.mock('@openjcockpit/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@openjcockpit/api')>();
  return {
    ...actual,
    getAgentRun: vi.fn(),
    stopAgentRun: vi.fn(),
    getApprovalGateContext: vi.fn(),
    submitApprovalDecision: vi.fn(),
    listWorkflowExecutions: vi.fn(),
    getWorkflowExecution: vi.fn(),
    getWorkflowGraph: vi.fn(),
    listWorkflows: vi.fn(),
  };
});

const GRAPH = {
  nodes: [
    { id: 'input', type: 'input', config: {} },
    { id: 'a', type: 'agent', config: {} },
    { id: 'review', type: 'approval', config: {} },
  ],
  edges: [
    { id: 'e1', source: { node: 'input' }, target: { node: 'a' } },
    { id: 'e2', source: { node: 'a' }, target: { node: 'review' } },
  ],
};

const event = (agentId: string, nodeId: string, iteration: number, status = 'OK') => ({
  timestamp: '2026-01-01T10:00:00Z',
  agentId,
  title: `${nodeId} ${status}`,
  status,
  evidenceRef: '',
  nodeId,
  iteration,
});

describe('WorkflowExecution of a graph run', () => {
  beforeEach(() => {
    stubExecutionDefaults();
    vi.mocked(workflowApi.getWorkflowGraph).mockResolvedValue(GRAPH);
  });

  it('paints the graph by node state and groups the events by node and round', async () => {
    vi.mocked(workflowApi.getWorkflowExecution).mockResolvedValue(
      runWithStatus('RUNNING', {
        events: [event('a#1', 'a', 1), event('a#2', 'a', 2, 'RUNNING')],
        nodeStates: {
          input: { status: 'OK', iteration: 1 },
          a: { status: 'RUNNING', iteration: 2 },
        },
      }),
    );

    await act(async () => {
      render(withQueryClient(<WorkflowExecution workflow={WORKFLOW} runId="run-1" />));
    });

    const list = await screen.findByRole('list', { name: 'Graph run, node by node' });
    expect(list.querySelector('[data-node-id="a"]')).toHaveAttribute('data-status', 'RUNNING');
    expect(list.querySelector('[data-node-id="a"]')).toHaveTextContent('×2');
    expect(screen.getByRole('heading', { name: 'a · round 2' })).toBeInTheDocument();
    // a graph run replaces the agent sequencer and the single-agent log
    expect(screen.queryByLabelText('Agent pipeline sequence')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Agent execution log')).not.toBeInTheDocument();
  });

  it('shows a run that finished with failures as needing attention', async () => {
    vi.mocked(workflowApi.getWorkflowExecution).mockResolvedValue(
      runWithStatus('COMPLETED_WITH_FAILURES', {
        events: [event('a#1', 'a', 1, 'FAILED')],
        nodeStates: { a: { status: 'FAILED', iteration: 1 } },
      }),
    );

    await act(async () => {
      render(withQueryClient(<WorkflowExecution workflow={WORKFLOW} runId="run-1" />));
    });

    expect(await screen.findByText('Completed with failures')).toBeInTheDocument();
    expect(screen.queryByText('Stop')).not.toBeInTheDocument();
  });

  it('names the approval node when a decision is submitted for a graph run', async () => {
    vi.mocked(workflowApi.getWorkflowExecution).mockResolvedValue(
      runWithStatus('AWAITING_APPROVAL', {
        events: [event('review#1', 'review', 1, 'AWAITING_APPROVAL')],
        nodeStates: { review: { status: 'AWAITING_APPROVAL', iteration: 1 } },
      }),
    );
    vi.mocked(workflowApi.getApprovalGateContext).mockResolvedValue({
      runId: 'run-1',
      workflowId: 'wf-1',
      placementStage: 'review',
      stageOutcome: 'NOT_APPLICABLE',
      changeSummary: 'Review the result.',
      changedPaths: [],
      changedFileCount: 0,
      omittedFileCount: 0,
      iteration: 1,
      maxFeedbackIterations: 3,
      feedbackSupported: false,
      furtherFeedbackAllowed: false,
      commentHistory: [],
      openedAt: new Date().toISOString(),
    });
    vi.mocked(workflowApi.submitApprovalDecision).mockResolvedValue({
      runId: 'run-1',
      status: 'RUNNING',
      iteration: 1,
      message: 'Accepted',
    });

    await act(async () => {
      render(withQueryClient(<WorkflowExecution workflow={WORKFLOW} runId="run-1" />));
    });
    (await screen.findByRole('button', { name: /^Accept$|Approve/i })).click();

    await waitFor(() =>
      expect(workflowApi.submitApprovalDecision).toHaveBeenCalledWith('run-1', {
        decision: 'ACCEPT',
        iteration: 1,
        comment: undefined,
        nodeId: 'review',
      }),
    );
  });
});
