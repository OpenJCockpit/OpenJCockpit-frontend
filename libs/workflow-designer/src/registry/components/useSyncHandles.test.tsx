import { renderHook } from '@testing-library/react';

import type { Port } from '@openjcockpit/workflow-designer-core';
import { useSyncHandles } from './useSyncHandles';

const update = vi.fn();
vi.mock('@xyflow/react', () => ({ useUpdateNodeInternals: () => update }));

const p = (id: string, direction: 'in' | 'out' = 'out'): Port => ({ id, direction });

describe('useSyncHandles', () => {
  beforeEach(() => update.mockClear());

  it('does not call on first render or unchanged ports', () => {
    const { rerender } = renderHook(({ ports }) => useSyncHandles('n', ports), {
      initialProps: { ports: [p('a')] },
    });
    expect(update).not.toHaveBeenCalled();
    rerender({ ports: [p('a')] });
    expect(update).not.toHaveBeenCalled();
  });

  it('calls once when the port set changes', () => {
    const { rerender } = renderHook(({ ports }) => useSyncHandles('n', ports), {
      initialProps: { ports: [p('a')] },
    });
    rerender({ ports: [p('a'), p('b')] });
    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith('n');
    rerender({ ports: [p('a'), p('b')] });
    expect(update).toHaveBeenCalledTimes(1);
  });
});
