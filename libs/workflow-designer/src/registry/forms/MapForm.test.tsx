import { fireEvent, render, screen } from '@testing-library/react';

import { MapForm } from './MapForm';

const base = { items: '{{input1.ids}}', concurrency: 'sequential' };
const setup = (c: Record<string, unknown> = base) => {
  const onChange = vi.fn();
  render(<MapForm nodeId="n" config={structuredClone(c)} issues={[]} onChange={onChange} />);
  return onChange;
};

describe('MapForm', () => {
  it('edits items', () => {
    const onChange = setup();
    fireEvent.change(screen.getByLabelText('Items'), { target: { value: '{{a.b}}' } });
    expect(onChange).toHaveBeenCalledWith({ items: '{{a.b}}' });
  });

  it('edits concurrency', () => {
    const onChange = setup();
    fireEvent.change(screen.getByLabelText('Concurrency'), { target: { value: 'parallel' } });
    expect(onChange).toHaveBeenCalledWith({ concurrency: 'parallel' });
  });
});
