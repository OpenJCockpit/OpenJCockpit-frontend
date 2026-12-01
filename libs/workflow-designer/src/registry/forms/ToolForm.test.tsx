import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ToolForm } from './ToolForm';

const setup = (c: Record<string, unknown>) => {
  const onChange = vi.fn();
  render(<ToolForm nodeId="n" config={structuredClone(c)} issues={[]} onChange={onChange} />);
  return onChange;
};

describe('ToolForm', () => {
  it('changing the tool emits arguments for the new tool, keeping matching names', () => {
    const onChange = setup({ tool: '', arguments: { query: 'kept', stale: 'x' } });
    fireEvent.change(screen.getByLabelText('Tool'), { target: { value: 'search_kb' } });
    expect(onChange).toHaveBeenCalledWith({ tool: 'search_kb', arguments: { query: 'kept' } });
  });

  it('fills new parameters with an empty string', () => {
    const onChange = setup({ tool: '', arguments: {} });
    fireEvent.change(screen.getByLabelText('Tool'), { target: { value: 'search_kb' } });
    expect(onChange).toHaveBeenCalledWith({ tool: 'search_kb', arguments: { query: '' } });
  });

  it('shows one field per declared parameter and the tool description', () => {
    setup({ tool: 'search_kb', arguments: { query: 'q' } });
    expect(screen.getByLabelText(/^query \(string\)/)).toHaveValue('q');
    expect(screen.getByText(/Searches the knowledge base/)).toBeInTheDocument();
  });

  it('lists undeclared arguments and lets them be removed', async () => {
    const onChange = setup({ tool: 'search_kb', arguments: { query: 'q', extra: 'e' } });
    expect(screen.getByText('Other arguments')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Remove argument extra' }));
    expect(onChange).toHaveBeenCalledWith({ arguments: { query: 'q' } });
  });

  it('edits arguments as key/value rows for an unknown tool', async () => {
    const onChange = setup({ tool: 'mystery', arguments: { a: '1' } });
    expect(screen.getByRole('option', { name: 'mystery (unknown)' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Add entry' }));
    expect(onChange).toHaveBeenCalledWith({ arguments: { a: '1', key1: '' } });
  });
});
