import { act, render } from '@testing-library/react';
import { shallow } from 'zustand/shallow';

import { useWorkflowStore, workflowStore } from './useWorkflowStore';
import { selectNodeById, selectWorkflowMeta } from './selectors';

afterEach(() => act(() => workflowStore.getState().loadWorkflow(initial)));
const initial = workflowStore.getState();

describe('useWorkflowStore', () => {
  it('does not re-render a meta subscriber when a node moves', () => {
    let renders = 0;
    function Meta() {
      renders++;
      return <p>{useWorkflowStore(selectWorkflowMeta, shallow).name}</p>;
    }
    render(<Meta />);
    const before = renders;
    act(() =>
      workflowStore.getState().onNodesChange([{ type: 'position', id: 'llm1', position: { x: 1, y: 1 }, dragging: true }])
    );
    expect(renders).toBe(before);
  });

  it('does not re-render a node subscriber when a different node moves', () => {
    let renders = 0;
    function Node() {
      renders++;
      return <p>{useWorkflowStore(selectNodeById('llm1'))?.id}</p>;
    }
    render(<Node />);
    const before = renders;
    act(() =>
      workflowStore.getState().onNodesChange([{ type: 'position', id: 'jev1', position: { x: 1, y: 1 }, dragging: true }])
    );
    expect(renders).toBe(before);
  });
});
