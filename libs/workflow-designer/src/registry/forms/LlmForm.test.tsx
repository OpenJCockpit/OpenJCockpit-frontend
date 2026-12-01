import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { builtInProviders } from '../providers';
import { LlmForm } from './LlmForm';

const base = {
  provider: 'anthropic',
  model: 'claude-sonnet-5',
  prompt: 'hi',
  systemPrompt: 'sys',
  temperature: 0.2,
};
const setup = (c: Record<string, unknown> = base) => {
  const onChange = vi.fn();
  render(<LlmForm nodeId="n" config={structuredClone(c)} issues={[]} onChange={onChange} />);
  return onChange;
};

describe('LlmForm', () => {
  it('shows the provider and its models', () => {
    setup();
    expect(screen.getByLabelText('Provider')).toHaveValue('anthropic');
    expect(screen.getByRole('option', { name: 'Claude Opus 5.5' })).toBeInTheDocument();
  });

  it('sets the first model of a newly chosen provider in the same patch', () => {
    const onChange = setup({ ...base, provider: 'mystery', model: 'x' });
    fireEvent.change(screen.getByLabelText('Provider'), { target: { value: 'anthropic' } });
    expect(onChange).toHaveBeenCalledWith({ provider: 'anthropic', model: 'claude-fable-5-1' });
  });

  it('uses a text field for the model of an unknown provider', () => {
    setup({ ...base, provider: 'mystery', model: 'x' });
    expect(screen.getByLabelText('Model').tagName).toBe('INPUT');
    expect(screen.getByRole('option', { name: 'mystery (unknown)' })).toBeInTheDocument();
  });

  it('emits systemPrompt undefined when emptied', async () => {
    const onChange = setup();
    await userEvent.clear(screen.getByLabelText('System prompt'));
    expect(onChange).toHaveBeenLastCalledWith({ systemPrompt: undefined });
  });

  it('edits the prompt', () => {
    const onChange = setup();
    fireEvent.change(screen.getByLabelText('Prompt'), {
      target: { value: 'Use {{input1.ticket}}' },
    });
    expect(onChange).toHaveBeenCalledWith({ prompt: 'Use {{input1.ticket}}' });
  });

  it('applies the number rules to temperature and max tokens', async () => {
    const onChange = setup();
    const temperature = screen.getByLabelText('Temperature');
    await userEvent.clear(temperature);
    expect(onChange).toHaveBeenLastCalledWith({ temperature: undefined });
    await userEvent.type(temperature, '1.5');
    expect(onChange).toHaveBeenLastCalledWith({ temperature: 1.5 });
    await userEvent.type(screen.getByLabelText('Max tokens'), '256');
    expect(onChange).toHaveBeenLastCalledWith({ maxTokens: 256 });
  });

  it('commits an output schema as parsed JSON', () => {
    const onChange = setup();
    fireEvent.change(screen.getByLabelText('Output schema'), {
      target: { value: '{"type":"object"}' },
    });
    expect(onChange).toHaveBeenCalledWith({ outputSchema: { type: 'object' } });
  });

  it('changes the model from the provider list', () => {
    const onChange = setup();
    fireEvent.change(screen.getByLabelText('Model'), { target: { value: 'claude-opus-5-5' } });
    expect(onChange).toHaveBeenCalledWith({ model: 'claude-opus-5-5' });
  });

  it('edits the model as free text for an unknown provider', () => {
    const onChange = setup({ ...base, provider: 'mystery', model: 'x' });
    fireEvent.change(screen.getByLabelText('Model'), { target: { value: 'y' } });
    expect(onChange).toHaveBeenCalledWith({ model: 'y' });
  });

  it('keeps the current model when the chosen provider lists none', () => {
    const anthropic = builtInProviders[0]!;
    const models = anthropic.models;
    anthropic.models = [];
    try {
      const onChange = setup({ ...base, provider: 'mystery', model: 'x' });
      fireEvent.change(screen.getByLabelText('Provider'), { target: { value: 'anthropic' } });
      expect(onChange).toHaveBeenCalledWith({ provider: 'anthropic', model: 'x' });
    } finally {
      anthropic.models = models;
    }
  });

  it('sets the system prompt when typed', () => {
    const onChange = setup({ ...base, systemPrompt: undefined });
    fireEvent.change(screen.getByLabelText('System prompt'), { target: { value: 'Be brief' } });
    expect(onChange).toHaveBeenCalledWith({ systemPrompt: 'Be brief' });
  });
});
