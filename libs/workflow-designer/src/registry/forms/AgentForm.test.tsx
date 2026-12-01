import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { HostCatalogProvider, type HostCatalog } from '../../catalog';
import { AgentForm } from './AgentForm';

const catalog: HostCatalog = {
  agents: [
    { ref: 'local:writer', label: 'Writer' },
    { ref: 'a2a:litellm:qa', label: 'QA engineer' },
  ],
  skills: [{ id: 'search_kb', label: 'Search knowledge base' }],
};
const base = { agentRef: 'local:writer', prompt: 'hi', tools: ['search_kb'], maxSteps: 10 };
const setup = (c: Record<string, unknown> = base) => {
  const onChange = vi.fn();
  render(
    <HostCatalogProvider catalog={catalog}>
      <AgentForm nodeId="n" config={structuredClone(c)} issues={[]} onChange={onChange} />
    </HostCatalogProvider>,
  );
  return onChange;
};

describe('AgentForm', () => {
  it('lists the host agents and emits the chosen ref', async () => {
    const onChange = setup();
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Writer',
      'QA engineer',
    ]);
    await userEvent.selectOptions(screen.getByLabelText('Agent'), 'a2a:litellm:qa');
    expect(onChange).toHaveBeenLastCalledWith({ agentRef: 'a2a:litellm:qa' });
  });

  it('keeps an agent the host no longer offers, marked unknown', () => {
    setup({ ...base, agentRef: 'local:gone' });
    expect(screen.getByRole('option', { name: 'local:gone (unknown)' })).toBeInTheDocument();
  });

  it('toggles skills', async () => {
    const onChange = setup();
    const box = screen.getByRole('checkbox', { name: 'Search knowledge base' });
    expect(box).toBeChecked();
    await userEvent.click(box);
    expect(onChange).toHaveBeenLastCalledWith({ tools: [] });
  });

  it('adds a skill', async () => {
    const onChange = setup({ ...base, tools: [] });
    await userEvent.click(screen.getByRole('checkbox', { name: 'Search knowledge base' }));
    expect(onChange).toHaveBeenLastCalledWith({ tools: ['search_kb'] });
  });

  it('shows unknown skills so they can be removed', () => {
    setup({ ...base, tools: ['mystery'] });
    expect(screen.getByRole('checkbox', { name: 'mystery (unknown)' })).toBeChecked();
  });

  it('edits maxSteps', () => {
    const onChange = setup();
    fireEvent.change(screen.getByLabelText('Max steps'), { target: { value: '5' } });
    expect(onChange).toHaveBeenLastCalledWith({ maxSteps: 5 });
  });

  it('edits the prompt', () => {
    const onChange = setup();
    fireEvent.change(screen.getByLabelText('Prompt'), { target: { value: 'Do it' } });
    expect(onChange).toHaveBeenCalledWith({ prompt: 'Do it' });
  });
});
