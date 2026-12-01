import { act, render, screen } from '@testing-library/react';
import { ReactFlow } from '@xyflow/react';

import { nodeTypes } from './registry';
import { demoStore } from './store/testUtils';
import { WorkflowDesigner } from './WorkflowDesigner';

const mount = (store = demoStore()) => {
  render(
    <div style={{ width: 800, height: 600 }}>
      <WorkflowDesigner store={store} />
    </div>,
  );
  return store;
};

describe('WorkflowDesigner', () => {
  it('renders the graph of the store it is given', async () => {
    mount();
    expect(await screen.findByText('Classify')).toBeInTheDocument();
    expect(screen.getByText('Draft escalation')).toBeInTheDocument();
  });

  it('does not touch localStorage for the document', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    mount();
    expect(await screen.findByText('Classify')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Workflow name' })).toBeInTheDocument();
    expect(setItem).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('renders the inspector beside the palette and canvas, showing the hint', async () => {
    mount();
    expect(await screen.findByRole('complementary', { name: 'Node palette' })).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: 'Node inspector' })).toHaveTextContent(
      'Select a node to edit it.',
    );
  });

  it('follows edits made to the store from outside', async () => {
    const store = mount();
    await screen.findByText('Draft escalation');
    act(() => store.getState().removeNodes(['llm1']));
    expect(screen.queryByText('Draft escalation')).not.toBeInTheDocument();
  });

  it('keeps two designers independent', async () => {
    const a = demoStore();
    const b = demoStore();
    render(
      <div style={{ width: 800, height: 600 }}>
        <WorkflowDesigner store={a} />
        <WorkflowDesigner store={b} />
      </div>,
    );
    await screen.findAllByText('Draft escalation');
    act(() => a.getState().removeNodes(['llm1']));
    expect(screen.getAllByText('Draft escalation')).toHaveLength(1);
  });

  it('renders an unknown node type through the fallback', async () => {
    render(
      <div style={{ width: 800, height: 600 }}>
        <ReactFlow
          nodeTypes={nodeTypes}
          nodes={[
            {
              id: 'x',
              type: 'mystery',
              position: { x: 0, y: 0 },
              data: { config: {}, join: 'any' },
            },
          ]}
          edges={[]}
        />
      </div>,
    );
    expect(await screen.findByText('Unknown node type')).toBeInTheDocument();
    expect(screen.getByText(/mystery/)).toBeInTheDocument();
  });
});
