import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { HostCatalogProvider, type HostCatalog } from '../../catalog';
import { ToolForm } from './ToolForm';

const catalog: HostCatalog = {
  agents: [],
  skills: [{ id: 'search_kb', label: 'Search knowledge base', description: 'Finds articles.' }],
};

const setup = (c: Record<string, unknown>, withCatalog: HostCatalog | null = catalog) => {
  const onChange = vi.fn();
  const form = <ToolForm nodeId="n" config={structuredClone(c)} issues={[]} onChange={onChange} />;
  render(
    withCatalog ? <HostCatalogProvider catalog={withCatalog}>{form}</HostCatalogProvider> : form,
  );
  return onChange;
};

describe('ToolForm', () => {
  it('offers the host skills and emits the chosen tool id', () => {
    const onChange = setup({ tool: '', arguments: { query: 'kept' } });
    fireEvent.change(screen.getByLabelText('Tool'), { target: { value: 'search_kb' } });
    expect(onChange).toHaveBeenCalledWith({ tool: 'search_kb' });
  });

  it('shows the description of the chosen skill', () => {
    setup({ tool: 'search_kb', arguments: {} });
    expect(screen.getByText('Finds articles.')).toBeInTheDocument();
  });

  it('keeps a tool the host no longer offers, marked unknown', () => {
    setup({ tool: 'mystery', arguments: {} });
    expect(screen.getByRole('option', { name: 'mystery (unknown)' })).toBeInTheDocument();
  });

  it('offers no tools without a host catalog', () => {
    setup({ tool: '', arguments: {} }, null);
    expect(within(screen.getByLabelText('Tool')).getAllByRole('option')).toHaveLength(1); // the placeholder
  });

  it('edits arguments as key/value rows', async () => {
    const onChange = setup({ tool: 'search_kb', arguments: { a: '1' } });
    await userEvent.click(screen.getByRole('button', { name: 'Add entry' }));
    expect(onChange).toHaveBeenCalledWith({ arguments: { a: '1', key1: '' } });
  });
});
