import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { fromDefinition } from '@openjcockpit/workflow-designer-core';
import SettingsPopover from './SettingsPopover';
import { fixtureDefinition, renderWithStore, workflowStore } from '../editorTestUtils';

describe('SettingsPopover', () => {
  it('sets and clears maxIterations, and setting it clears the cycle warning', async () => {
    const user = userEvent.setup();
    const def = fixtureDefinition();
    renderWithStore(<SettingsPopover />, def);
    act(() => workflowStore.getState().loadWorkflow(fromDefinition({ ...def, settings: {} })));
    await user.click(screen.getByRole('button', { name: 'Workflow settings' }));
    const input = screen.getByLabelText('Max iterations');
    await user.type(input, '5');
    expect(workflowStore.getState().settings.maxIterations).toBe(5);
    expect(workflowStore.getState().issues.some((i) => i.code === 'graph.cycle-no-limit')).toBe(
      false,
    );
    await user.clear(input);
    expect(workflowStore.getState().settings.maxIterations).toBeUndefined();
  });

  it('edits the description', async () => {
    const user = userEvent.setup();
    renderWithStore(<SettingsPopover />);
    await user.click(screen.getByRole('button', { name: 'Workflow settings' }));
    await user.type(screen.getByLabelText('Description'), 'hi');
    expect(workflowStore.getState().description).toContain('hi');
  });

  it('clears the description when the field is emptied', async () => {
    const user = userEvent.setup();
    renderWithStore(<SettingsPopover />);
    await user.click(screen.getByRole('button', { name: 'Workflow settings' }));
    const field = screen.getByLabelText('Description');
    await user.type(field, 'x');
    expect(workflowStore.getState().description).toContain('x');
    await user.clear(field);
    expect(workflowStore.getState().description).toBeUndefined();
  });

  it('ignores a max iterations value that is not a whole number of at least 1', async () => {
    const user = userEvent.setup();
    renderWithStore(<SettingsPopover />);
    await user.click(screen.getByRole('button', { name: 'Workflow settings' }));
    const input = screen.getByLabelText('Max iterations');
    const before = workflowStore.getState().settings.maxIterations;
    fireEvent.change(input, { target: { value: '0' } });
    fireEvent.change(input, { target: { value: '2.5' } });
    expect(workflowStore.getState().settings.maxIterations).toBe(before);
  });
});
