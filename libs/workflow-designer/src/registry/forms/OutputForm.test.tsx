import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { OutputForm } from './OutputForm';

const setup = (value: unknown) => {
  const onChange = vi.fn();
  render(<OutputForm nodeId="n" config={{ value }} issues={[]} onChange={onChange} />);
  return onChange;
};

describe('OutputForm', () => {
  it('edits text', () => {
    const onChange = setup('hi');
    fireEvent.change(screen.getByLabelText('Value'), { target: { value: '{{llm1.text}}' } });
    expect(onChange).toHaveBeenCalledWith({ value: '{{llm1.text}}' });
  });

  it('switches mode, resetting the value', async () => {
    const text = setup('hi');
    await userEvent.click(screen.getByRole('radio', { name: 'Fields' }));
    expect(text).toHaveBeenCalledWith({ value: {} });
    document.body.innerHTML = '';
    const fields = setup({ a: 'x' });
    await userEvent.click(screen.getByRole('radio', { name: 'Text' }));
    expect(fields).toHaveBeenCalledWith({ value: '' });
  });

  it('shows non-string values read-only and keeps them across edits', async () => {
    const onChange = setup({ a: 'x', n: 3 });
    expect(screen.getByText('n: 3')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Value'), 'y');
    expect(onChange).toHaveBeenLastCalledWith({ value: { a: 'xy', n: 3 } });
    await userEvent.click(screen.getByRole('button', { name: 'Remove n' }));
    expect(onChange).toHaveBeenLastCalledWith({ value: { a: 'x' } });
  });
});
