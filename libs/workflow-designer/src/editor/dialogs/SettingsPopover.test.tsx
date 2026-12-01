import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { fromDefinition } from '@openjcockpit/workflow-designer-core';
import { workflowStore } from '../../store';
import { renderWithPersistence, fixtureDefinition } from '../persistence/persistenceTestUtils';
import SettingsPopover from './SettingsPopover';

describe('SettingsPopover', () => {
  it('sets and clears maxIterations, and setting it clears the cycle warning', async () => {
    const user = userEvent.setup();
    const def = fixtureDefinition();
    const { autosave } = renderWithPersistence(<SettingsPopover />, def);
    act(() => workflowStore.getState().loadWorkflow(fromDefinition({ ...def, settings: {} })));
    await user.click(screen.getByRole('button', { name: 'Workflow settings' }));
    const input = screen.getByLabelText('Max iterations');
    await user.type(input, '5');
    expect(workflowStore.getState().settings.maxIterations).toBe(5);
    expect(workflowStore.getState().issues.some((i) => i.code === 'graph.cycle-no-limit')).toBe(false);
    await user.clear(input);
    expect(workflowStore.getState().settings.maxIterations).toBeUndefined();
    autosave.stop();
  });

  it('edits the description', async () => {
    const user = userEvent.setup();
    const { autosave } = renderWithPersistence(<SettingsPopover />);
    await user.click(screen.getByRole('button', { name: 'Workflow settings' }));
    await user.type(screen.getByLabelText('Description'), 'hi');
    expect(workflowStore.getState().description).toContain('hi');
    autosave.stop();
  });
});
