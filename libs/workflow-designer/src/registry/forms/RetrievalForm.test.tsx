import { fireEvent, render, screen } from '@testing-library/react';

import { builtInRetrievalSources } from '@openjcockpit/workflow-designer-core';
import { RetrievalForm } from './RetrievalForm';

const base = { source: 'knowledge_base', query: '{{input1.ticket}}', topK: 5 };
const setup = (c: Record<string, unknown> = base) => {
  const onChange = vi.fn();
  render(<RetrievalForm nodeId="n" config={structuredClone(c)} issues={[]} onChange={onChange} />);
  return onChange;
};

describe('RetrievalForm', () => {
  it('shows known sources', () => {
    setup();
    expect(screen.getByLabelText('Source')).toHaveValue('knowledge_base');
    expect(screen.getByRole('option', { name: 'Knowledge base' })).toBeInTheDocument();
  });

  it('edits the query and topK', () => {
    const onChange = setup();
    fireEvent.change(screen.getByLabelText('Query'), { target: { value: '{{a.b}}' } });
    expect(onChange).toHaveBeenCalledWith({ query: '{{a.b}}' });
    fireEvent.change(screen.getByLabelText('Top K'), { target: { value: '10' } });
    expect(onChange).toHaveBeenCalledWith({ topK: 10 });
  });

  it('edits minScore', () => {
    const onChange = setup();
    fireEvent.change(screen.getByLabelText('Min score'), { target: { value: '0.5' } });
    expect(onChange).toHaveBeenCalledWith({ minScore: 0.5 });
  });

  it('edits filters via the key/value list', () => {
    const onChange = setup({ ...base, filters: { team: 'x' } });
    fireEvent.change(screen.getByLabelText('Value'), { target: { value: '{{$vars.team}}' } });
    expect(onChange).toHaveBeenCalledWith({ filters: { team: '{{$vars.team}}' } });
  });

  it('shows the description of the chosen source', () => {
    const sources = builtInRetrievalSources;
    sources.push({ id: 'wiki', label: 'Wiki', description: 'Company wiki pages' });
    try {
      setup({ ...base, source: 'wiki' });
      expect(screen.getByText('Company wiki pages')).toBeInTheDocument();
    } finally {
      sources.pop();
    }
  });

  it('shows no description for a source without one', () => {
    setup();
    expect(screen.queryByText('Company wiki pages')).toBeNull();
  });

  it('edits the source', () => {
    const onChange = setup({ ...base, source: '' });
    fireEvent.change(screen.getByLabelText('Source'), { target: { value: 'knowledge_base' } });
    expect(onChange).toHaveBeenCalledWith({ source: 'knowledge_base' });
  });
});
