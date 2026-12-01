import { fireEvent, render, screen } from '@testing-library/react';

import { TransformForm } from './TransformForm';

const fieldsConfig = { mode: 'fields', fields: [{ name: 'a', value: '{{x.y}}' }] };
const codeConfig = { mode: 'code', code: 'return {};' };
const setup = (c: Record<string, unknown>) => {
  const onChange = vi.fn();
  render(<TransformForm nodeId="n" config={structuredClone(c)} issues={[]} onChange={onChange} />);
  return onChange;
};

describe('TransformForm', () => {
  it('switching to code mode resets to an empty code string', () => {
    const onChange = setup(fieldsConfig);
    fireEvent.change(screen.getByLabelText('Mode'), { target: { value: 'code' } });
    expect(onChange).toHaveBeenCalledWith({ mode: 'code', code: '' });
  });

  it('switching to fields mode resets to an empty field list', () => {
    const onChange = setup(codeConfig);
    fireEvent.change(screen.getByLabelText('Mode'), { target: { value: 'fields' } });
    expect(onChange).toHaveBeenCalledWith({ mode: 'fields', fields: [] });
  });

  it('edits a field name, value and parseJson checkbox', () => {
    const onChange = setup(fieldsConfig);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'renamed' } });
    expect(onChange).toHaveBeenCalledWith({ fields: [{ name: 'renamed', value: '{{x.y}}' }] });
    fireEvent.click(screen.getByLabelText('Parse as JSON'));
    expect(onChange).toHaveBeenCalledWith({
      fields: [{ name: 'a', value: '{{x.y}}', parseJson: true }],
    });
  });

  it('edits code as raw text', () => {
    const onChange = setup(codeConfig);
    fireEvent.change(screen.getByLabelText('Code'), { target: { value: 'return { x: 1 };' } });
    expect(onChange).toHaveBeenCalledWith({ code: 'return { x: 1 };' });
  });

  it('commits an output schema as parsed JSON in code mode', () => {
    const onChange = setup(codeConfig);
    fireEvent.change(screen.getByLabelText('Output schema'), {
      target: { value: '{"type":"object"}' },
    });
    expect(onChange).toHaveBeenCalledWith({ outputSchema: { type: 'object' } });
  });

  it('edits a field value', () => {
    const onChange = setup(fieldsConfig);
    fireEvent.change(screen.getByLabelText('Value'), { target: { value: 'v' } });
    expect(onChange).toHaveBeenCalledWith({ fields: [{ name: 'a', value: 'v' }] });
  });

  it('clears parseJson when the checkbox is unchecked', () => {
    const onChange = setup({
      mode: 'fields',
      fields: [{ name: 'a', value: '1', parseJson: true }],
    });
    fireEvent.click(screen.getByLabelText('Parse as JSON'));
    expect(onChange).toHaveBeenCalledWith({
      fields: [{ name: 'a', value: '1', parseJson: undefined }],
    });
  });

  it('adds a field with the smallest unused name', () => {
    const onChange = setup(fieldsConfig);
    fireEvent.click(screen.getByRole('button', { name: 'Add field' }));
    expect(onChange).toHaveBeenCalledWith({
      fields: [
        { name: 'a', value: '{{x.y}}' },
        { name: 'field1', value: '' },
      ],
    });
  });
});
