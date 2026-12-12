import { act, fireEvent, render as rtlRender, screen, waitFor } from '@testing-library/react';
import { chooseOption, optionLabels } from '@openjcockpit/ui/testing';
import { useEffect, useState, type ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as workflowApi from '@openjcockpit/api';
import type { AgentDefinition, WorkflowDefinition } from '@openjcockpit/api';
import { withQueryClient } from '../../../../testUtils/queryClient';
import { chainGraph } from '../../../../testUtils/graphFixtures';
import { WorkflowEditor } from './WorkflowEditor';
import type { WorkflowDraft } from './OrbEditor';

const agent = (id: string, name: string): AgentDefinition => ({
  id,
  name,
  role: 'Local',
  description: '',
  sequenceOrder: 0,
  inputType: '',
  outputType: '',
});
const AGENTS = [agent('a', 'Alpha'), agent('b', 'Beta')];

const render = (ui: ReactElement) => rtlRender(withQueryClient(ui));

vi.mock('@openjcockpit/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openjcockpit/api')>()),
  getWorkflowGraph: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(workflowApi.getWorkflowGraph).mockResolvedValue(chainGraph(['a', 'b']));
});

const baseForm = {
  id: 'wf-1',
  name: 'Flow',
  projectName: '',
  description: '',
  status: 'ACTIVE',
} as WorkflowDefinition;

let latest: WorkflowDraft;

interface HarnessProps {
  isNew?: boolean;
  initial?: WorkflowDefinition;
  orbError?: string | null;
  saveError?: string | null;
  items?: WorkflowDefinition[];
  onSave?: () => void;
  onCancel?: () => void;
}

// Field hints render inside the <label>, so match on the label's leading text.
const field = (label: string) =>
  screen.getByLabelText(new RegExp(`^${label.replace(/[()*]/g, '\\$&')}`));

function Harness({
  isNew = false,
  initial = baseForm,
  orbError = null,
  saveError = null,
  items = [],
  onSave = () => {},
  onCancel = () => {},
}: HarnessProps) {
  const [form, setForm] = useState<WorkflowDraft>(initial);
  useEffect(() => {
    latest = form;
  });
  return (
    <WorkflowEditor
      isNew={isNew}
      form={form}
      setForm={setForm}
      saving={false}
      onSave={onSave}
      onCancel={onCancel}
      groups={[{ id: 'g1', name: 'Group One', description: '', projectName: '' }]}
      items={items}
      availableAgents={AGENTS}
      orbError={orbError}
      saveError={saveError}
    />
  );
}

describe('WorkflowEditor', () => {
  it('locks the id when editing and unlocks it for a new workflow', () => {
    const { unmount } = render(<Harness />);
    expect(screen.getByRole('heading', { name: 'Edit workflow' })).toBeInTheDocument();
    expect(field('Workflow ID')).toBeDisabled();
    unmount();
    render(<Harness isNew />);
    expect(screen.getByRole('heading', { name: 'New workflow' })).toBeInTheDocument();
    expect(field('Workflow ID')).toBeEnabled();
  });

  it.each([
    ['Workflow name', 'name', 'Renamed'],
    ['Project name', 'projectName', 'Proj'],
    ['Status', 'status', 'DRAFT'],
    ['Description', 'description', 'Desc'],
    ['Prompt instructions (prefix)', 'promptInstructions', 'Do it'],
  ])('updates %s', (label, key, value) => {
    render(<Harness />);
    fireEvent.change(field(label), { target: { value } });
    expect(latest).toMatchObject({ [key]: value });
  });

  it('updates Group', () => {
    render(<Harness />);
    chooseOption(field('Group'), 'Group One');
    expect(latest).toMatchObject({ groupId: 'g1' });
  });

  it('edits the execution customer id', () => {
    render(<Harness />);
    fireEvent.change(field('Customer ID (execution)'), {
      target: { value: 'cust-1' },
    });
    expect(latest.execution).toMatchObject({ customerId: 'cust-1' });
  });

  it('toggles prompt-on-start', () => {
    render(<Harness />);
    fireEvent.click(screen.getByLabelText(/Ask for prompt on start/));
    expect(latest.promptRequired).toBe(true);
  });

  it('toggles the dashboard button trigger with defaults for the other triggers', () => {
    render(<Harness />);
    fireEvent.click(screen.getByLabelText(/Dashboard button trigger/));
    expect(latest.trigger).toEqual({
      hermesSignalEnabled: false,
      fileDeliveryEnabled: false,
      dashboardButtonEnabled: true,
    });
  });

  it('keeps existing trigger flags when toggling the dashboard button', () => {
    render(
      <Harness
        initial={{
          ...baseForm,
          trigger: {
            hermesSignalEnabled: true,
            fileDeliveryEnabled: false,
            dashboardButtonEnabled: true,
          },
        }}
      />,
    );
    fireEvent.click(screen.getByLabelText(/Dashboard button trigger/));
    expect(latest.trigger).toEqual({
      hermesSignalEnabled: true,
      fileDeliveryEnabled: false,
      dashboardButtonEnabled: false,
    });
  });

  it('edits the workflow id of a new workflow', () => {
    render(<Harness isNew />);
    fireEvent.change(field('Workflow ID'), { target: { value: 'wf-custom' } });
    expect(latest.id).toBe('wf-custom');
  });

  // optionLabels opens and closes the list, so it must not run inside waitFor's retry loop.
  async function loadedGraph() {
    await waitFor(() => expect(workflowApi.getWorkflowGraph).toHaveBeenCalledWith('wf-1'));
    await act(async () => {});
  }

  it('renders a workflow that has no graph yet', async () => {
    vi.mocked(workflowApi.getWorkflowGraph).mockRejectedValue(new Error('404'));
    render(<Harness initial={{ ...baseForm, workflowOrbs: [{} as never] }} />);
    await loadedGraph();
    expect(field('Workflow name')).toHaveValue('Flow');
    expect(optionLabels(field('Placement anchor'))).toEqual(['Run first (before any agent stage)']);
  });

  it('offers the agent nodes of the saved graph as orb placement anchors, in execution order', async () => {
    render(<Harness initial={{ ...baseForm, workflowOrbs: [{} as never] }} />);
    await loadedGraph();
    expect(optionLabels(field('Placement anchor'))).toEqual([
      'Run first (before any agent stage)',
      'Alpha',
      'Beta',
    ]);
  });

  it('offers only legal orb targets', () => {
    const other: WorkflowDefinition = { ...baseForm, id: 'wf-2', name: 'Other flow' };
    render(
      <Harness items={[baseForm, other]} initial={{ ...baseForm, workflowOrbs: [{} as never] }} />,
    );
    expect(optionLabels(field('Referenced workflow'))).toEqual([
      'Select a workflow…',
      'Other flow',
    ]);
  });

  it('shows the orb error and wires Save/Cancel', () => {
    const onSave = vi.fn();
    const onCancel = vi.fn();
    render(
      <Harness orbError="Too many orbs" saveError="Boom" onSave={onSave} onCancel={onCancel} />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Too many orbs');
    expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute(
      'aria-describedby',
      'workflow-save-error',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onSave).toHaveBeenCalledOnce();
    expect(onCancel).toHaveBeenCalledOnce();
  });
});
