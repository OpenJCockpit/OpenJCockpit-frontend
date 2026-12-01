import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { InputForm } from './InputForm';

const config = { fields: [{ name: 'ticket', type: 'string', required: true }] };
const setup = (c: unknown = config) => {
  const onChange = vi.fn();
  render(<InputForm nodeId="n" config={structuredClone(c)} issues={[]} onChange={onChange} />);
  return onChange;
};

describe('InputForm', () => {
  it('adds a field with the smallest unused name', async () => {
    const onChange = setup({ fields: [{ name: 'field1', type: 'string' }] });
    await userEvent.click(screen.getByRole('button', { name: 'Add field' }));
    expect(onChange).toHaveBeenCalledWith({
      fields: [
        { name: 'field1', type: 'string' },
        { name: 'field2', type: 'string' },
      ],
    });
  });

  it('renames, retypes and unrequires a field', async () => {
    const onChange = setup();
    await userEvent.type(screen.getByLabelText('Name'), 's');
    expect(onChange).toHaveBeenLastCalledWith({
      fields: [{ name: 'tickets', type: 'string', required: true }],
    });
    await userEvent.selectOptions(screen.getByLabelText('Type'), 'number');
    expect(onChange).toHaveBeenLastCalledWith({
      fields: [{ name: 'ticket', type: 'number', required: true }],
    });
    await userEvent.click(screen.getByLabelText('Required'));
    expect(onChange).toHaveBeenLastCalledWith({ fields: [{ name: 'ticket', type: 'string' }] });
  });

  it('removes a field', async () => {
    const onChange = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Remove field 1' }));
    expect(onChange).toHaveBeenCalledWith({ fields: [] });
  });

  it('marks a field required', async () => {
    const onChange = setup({ fields: [{ name: 'ticket', type: 'string' }] });
    await userEvent.click(screen.getByLabelText('Required'));
    expect(onChange).toHaveBeenLastCalledWith({
      fields: [{ name: 'ticket', type: 'string', required: true }],
    });
  });
});
