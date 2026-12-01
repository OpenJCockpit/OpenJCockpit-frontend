import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { AgentForm } from './AgentForm';

const base = {
  provider: 'anthropic',
  model: 'claude-sonnet-5',
  prompt: 'hi',
  tools: ['search_kb'],
  maxSteps: 10,
};
const setup = (c: Record<string, unknown> = base) => {
  const onChange = vi.fn();
  render(<AgentForm nodeId="n" config={structuredClone(c)} issues={[]} onChange={onChange} />);
  return onChange;
};

describe('AgentForm', () => {
  it('applies a preset when an agent type is picked', async () => {
    const onChange = setup();
    await userEvent.selectOptions(screen.getByLabelText('Agent type'), 'writer');
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        agentType: 'writer',
        model: 'claude-opus-5-5',
        tools: [],
        maxSteps: 5,
      }),
    );
  });

  it('picking Custom only clears agentType', async () => {
    const onChange = setup({ ...base, agentType: 'writer' });
    await userEvent.selectOptions(screen.getByLabelText('Agent type'), '');
    expect(onChange).toHaveBeenLastCalledWith({ agentType: undefined });
  });

  it('toggles tools', async () => {
    const onChange = setup();
    const box = screen.getByRole('checkbox', { name: 'Search knowledge base' });
    expect(box).toBeChecked();
    await userEvent.click(box);
    expect(onChange).toHaveBeenLastCalledWith({ tools: [] });
  });

  it('adds a tool', async () => {
    const onChange = setup({ ...base, tools: [] });
    await userEvent.click(screen.getByRole('checkbox', { name: 'Search knowledge base' }));
    expect(onChange).toHaveBeenLastCalledWith({ tools: ['search_kb'] });
  });

  it('shows unknown tools so they can be removed', () => {
    setup({ ...base, tools: ['mystery'] });
    expect(screen.getByRole('checkbox', { name: 'mystery (unknown)' })).toBeChecked();
  });

  it('edits maxSteps', () => {
    const onChange = setup();
    fireEvent.change(screen.getByLabelText('Max steps'), { target: { value: '5' } });
    expect(onChange).toHaveBeenLastCalledWith({ maxSteps: 5 });
  });
});
