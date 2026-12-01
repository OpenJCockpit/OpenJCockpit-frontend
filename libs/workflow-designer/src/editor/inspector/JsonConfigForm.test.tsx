import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { registry } from '../../registry';
import { builtInNodeTypes } from '@openjcockpit/workflow-designer-core';
import JsonConfigForm from './JsonConfigForm';
import { loadFixture, node } from './inspectorTestUtils';
import { renderWithStore, workflowStore } from '../editorTestUtils';

beforeEach(() => loadFixture());

const renderForm = (id: string, type: string, problems: string[] = []) =>
  renderWithStore(
    <JsonConfigForm
      nodeId={id}
      type={type}
      config={node(id).data.config!}
      entry={registry.get(type)}
      problems={problems}
    />,
  );
const editor = () => screen.getByLabelText('Config (JSON)');

describe('JsonConfigForm', () => {
  it('commits valid object JSON', () => {
    renderForm('llm1', 'llm');
    fireEvent.change(editor(), { target: { value: '{"provider":"a","model":"b","prompt":"p"}' } });
    expect(node('llm1').data.config!).toEqual({ provider: 'a', model: 'b', prompt: 'p' });
  });

  it('keeps draft and message for invalid JSON, without committing', () => {
    renderForm('llm1', 'llm');
    const before = node('llm1').data.config!;
    fireEvent.change(editor(), { target: { value: '{nope' } });
    expect(node('llm1').data.config!).toBe(before);
    expect(editor()).toHaveValue('{nope');
    expect(editor()).toHaveAttribute('aria-invalid', 'true');
  });

  it('leaves the config alone when the editor is cleared', () => {
    renderForm('llm1', 'llm');
    const before = node('llm1').data.config!;
    fireEvent.change(editor(), { target: { value: '' } });
    expect(node('llm1').data.config!).toBe(before);
  });

  it.each(['[]', '3', 'null'])('rejects %s as not an object', (text) => {
    renderForm('llm1', 'llm');
    const before = node('llm1').data.config!;
    fireEvent.change(editor(), { target: { value: text } });
    expect(node('llm1').data.config!).toBe(before);
    expect(screen.getByText('Config must be a JSON object.')).toBeInTheDocument();
  });

  it('explains an unknown type and offers no reset', () => {
    renderForm('llm1', 'mystery');
    expect(
      screen.getByText('Unknown node type "mystery". Its config is kept as-is.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reset to defaults' })).not.toBeInTheDocument();
  });

  it('explains an invalid config and resets to a copy of the defaults', async () => {
    renderForm('llm1', 'llm', ['model: Invalid input']);
    expect(screen.getByText("This config doesn't match the LLM schema.")).toBeInTheDocument();
    expect(screen.getByText('model: Invalid input')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Reset to defaults' }));
    const config = node('llm1').data.config!;
    expect(config).toEqual(builtInNodeTypes.llm!.defaultConfig);
    expect(config).not.toBe(builtInNodeTypes.llm!.defaultConfig);
    config.prompt = 'mutated';
    expect((builtInNodeTypes.llm!.defaultConfig as Record<string, unknown>).prompt).toBe('');
  });

  it('leaves the config reference-equal when opened and blurred', async () => {
    renderForm('llm1', 'llm');
    const before = node('llm1').data.config!;
    await userEvent.click(editor());
    await userEvent.tab();
    expect(workflowStore.getState().nodes.find((n) => n.id === 'llm1')!.data.config!).toBe(before);
  });
});
