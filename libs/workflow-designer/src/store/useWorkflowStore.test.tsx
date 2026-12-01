import { act, render } from '@testing-library/react';
import { shallow } from 'zustand/shallow';

import { selectNodeById, selectWorkflowMeta } from './selectors';
import { demoStore, renderWithStore } from './testUtils';
import { useWorkflowStore, useWorkflowStoreApi } from './useWorkflowStore';

describe('useWorkflowStore', () => {
  it('does not re-render a meta subscriber when a node moves', () => {
    let renders = 0;
    function Meta() {
      renders++;
      return <p>{useWorkflowStore(selectWorkflowMeta, shallow).name}</p>;
    }
    const { store } = renderWithStore(<Meta />);
    const before = renders;
    act(() =>
      store
        .getState()
        .onNodesChange([
          { type: 'position', id: 'llm1', position: { x: 1, y: 1 }, dragging: true },
        ]),
    );
    expect(renders).toBe(before);
  });

  it('does not re-render a node subscriber when a different node moves', () => {
    let renders = 0;
    function Node() {
      renders++;
      return <p>{useWorkflowStore(selectNodeById('llm1'))?.id}</p>;
    }
    const { store } = renderWithStore(<Node />);
    const before = renders;
    act(() =>
      store
        .getState()
        .onNodesChange([
          { type: 'position', id: 'jev1', position: { x: 1, y: 1 }, dragging: true },
        ]),
    );
    expect(renders).toBe(before);
  });

  it('keeps editors isolated: two providers do not share a document', () => {
    const a = demoStore();
    const b = demoStore();
    function Name() {
      return <p>{useWorkflowStore((s) => s.name)}</p>;
    }
    const first = renderWithStore(<Name />, { store: a });
    const second = renderWithStore(<Name />, { store: b });
    act(() => a.getState().updateMeta({ name: 'Only A' }));
    expect(first.container).toHaveTextContent('Only A');
    expect(second.container).not.toHaveTextContent('Only A');
  });

  it('throws a clear error outside a provider', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    function Bare() {
      useWorkflowStoreApi();
      return null;
    }
    expect(() => render(<Bare />)).toThrow(/WorkflowStoreProvider/);
    spy.mockRestore();
  });
});
