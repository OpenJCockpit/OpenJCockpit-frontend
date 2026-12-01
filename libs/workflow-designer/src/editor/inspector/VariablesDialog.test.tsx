import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReactFlowProvider } from '@xyflow/react';

import { fromDefinition } from '@openjcockpit/workflow-designer-core';
import { useUiStore } from '../uiStore';
import VariablesDialog from './VariablesDialog';
import { fixtureDefinition, renderWithStore, workflowStore } from '../editorTestUtils';

const llmPrompt = () =>
  workflowStore.getState().nodes.find((n) => n.id === 'llm1')!.data.config!.prompt;

beforeEach(() => {
  act(() => {
    workflowStore.getState().loadWorkflow(
      fromDefinition({
        ...fixtureDefinition(),
        variables: [
          { name: 'tone', type: 'string', default: 'kind' },
          { name: 'limit', type: 'number' },
        ],
      }),
    );
    const llm = workflowStore.getState().nodes.find((n) => n.id === 'llm1')!;
    workflowStore
      .getState()
      .updateNodeConfig('llm1', { ...llm.data.config!, prompt: 'Be {{$vars.tone}}' });
    useUiStore.setState({ variablesOpen: true });
  });
});

afterEach(() => act(() => useUiStore.setState({ variablesOpen: false })));

const setup = () => {
  const user = userEvent.setup();
  renderWithStore(
    <ReactFlowProvider>
      <VariablesDialog />
    </ReactFlowProvider>,
  );
  return user;
};

describe('VariablesDialog', () => {
  it('shows an empty state with the syntax hint', () => {
    act(() => workflowStore.getState().setVariables([]));
    setup();
    expect(screen.getByText(/No variables declared/)).toBeInTheDocument();
    expect(screen.getByText('{{$vars.name}}')).toBeInTheDocument();
  });

  it('adds a variable with the first free name', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Add variable' }));
    expect(workflowStore.getState().variables.map((v) => v.name)).toEqual([
      'tone',
      'limit',
      'var1',
    ]);
    expect(screen.getAllByLabelText('Variable name')[2]).toHaveFocus();
  });

  it('renames on blur and rewrites references', async () => {
    const user = setup();
    const name = screen.getAllByLabelText('Variable name')[0]!;
    await user.clear(name);
    await user.type(name, 'mood');
    expect(workflowStore.getState().variables[0]!.name).toBe('tone'); // not per keystroke
    await user.tab();
    expect(workflowStore.getState().variables[0]!.name).toBe('mood');
    expect(llmPrompt()).toBe('Be {{$vars.mood}}');
  });

  it('blocks invalid and duplicate names with an inline error', async () => {
    const user = setup();
    const name = screen.getAllByLabelText('Variable name')[0]!;
    await user.clear(name);
    await user.type(name, 'Bad Name{Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent('lowercase letters');
    expect(workflowStore.getState().variables[0]!.name).toBe('tone');
    await user.clear(name);
    await user.type(name, 'limit{Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent('already uses');
  });

  it('changes type and reports a cleared default', async () => {
    const user = setup();
    await user.selectOptions(screen.getAllByLabelText('Type')[0]!, 'number');
    expect(workflowStore.getState().variables[0]).toEqual({ name: 'tone', type: 'number' });
    expect(screen.getByRole('status')).toHaveTextContent('Default cleared');
  });

  it('sets a number default and clears it when emptied', async () => {
    const user = setup();
    const input = screen.getAllByLabelText('Default')[1]!;
    await user.type(input, '7');
    await user.tab();
    expect(workflowStore.getState().variables[1]!.default).toBe(7);
    await user.clear(input);
    await user.tab();
    expect(workflowStore.getState().variables[1]).toEqual({ name: 'limit', type: 'number' });
  });

  it('rejects invalid JSON defaults', async () => {
    const user = setup();
    await user.selectOptions(screen.getAllByLabelText('Type')[1]!, 'json');
    const box = screen.getAllByLabelText('Default')[1]!;
    await user.type(box, '{{oops');
    await user.tab();
    expect(screen.getByRole('status')).toHaveTextContent('Invalid JSON');
    expect(workflowStore.getState().variables[1]!.default).toBeUndefined();
    await user.clear(box);
    await user.type(box, '[[1, 2]');
    await user.tab();
    expect(workflowStore.getState().variables[1]!.default).toEqual([1, 2]);
  });

  it('deletes an unused variable at once', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Delete limit' }));
    expect(workflowStore.getState().variables.map((v) => v.name)).toEqual(['tone']);
  });

  it('asks before deleting a used variable', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Delete tone' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Used by 1 field');
    expect(workflowStore.getState().variables).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Delete anyway' }));
    expect(workflowStore.getState().variables.map((v) => v.name)).toEqual(['limit']);
    expect(workflowStore.getState().issues.some((i) => i.code === 'ref.unknown-variable')).toBe(
      true,
    );
  });

  it('lists uses and focuses the node when one is clicked', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Used by 1 field' }));
    await user.click(screen.getByRole('button', { name: 'llm1 · prompt' }));
    expect(useUiStore.getState().variablesOpen).toBe(false);
    expect(
      workflowStore
        .getState()
        .nodes.filter((n) => n.selected)
        .map((n) => n.id),
    ).toEqual(['llm1']);
  });

  it('flags every row that shares a name', () => {
    act(() =>
      workflowStore.getState().setVariables([
        { name: 'same', type: 'string' },
        { name: 'same', type: 'number' },
        { name: 'solo', type: 'string' },
      ]),
    );
    setup();
    expect(screen.getAllByRole('alert')).toHaveLength(2);
  });

  it('closes from its close button', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(useUiStore.getState().variablesOpen).toBe(false);
  });

  it('opens from the settings popover', async () => {
    const { default: SettingsPopover } = await import('../dialogs/SettingsPopover');
    act(() => useUiStore.setState({ variablesOpen: false }));
    const user = userEvent.setup();
    renderWithStore(<SettingsPopover />);
    await user.click(screen.getByRole('button', { name: 'Workflow settings' }));
    await user.click(screen.getByRole('button', { name: /Variables \(2\)/ }));
    expect(useUiStore.getState().variablesOpen).toBe(true);
  });
});
