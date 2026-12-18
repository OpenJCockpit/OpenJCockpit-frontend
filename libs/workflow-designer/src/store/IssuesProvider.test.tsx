import { act, screen } from '@testing-library/react';
import { ReactFlow, ReactFlowProvider } from '@xyflow/react';

import { nodeTypes } from '../registry';
import { IssuesProvider } from './IssuesProvider';
import { demoStore, renderWithStore } from './testUtils';
import { useWorkflowStore } from './useWorkflowStore';

function Canvas() {
  const nodes = useWorkflowStore((s) => s.nodes);
  return <ReactFlow nodes={nodes} nodeTypes={nodeTypes} edges={[]} />;
}

describe('IssuesProvider', () => {
  it('shows a node issue and clears it once the config is fixed', async () => {
    const store = demoStore();
    const good = store.getState().nodes.find((n) => n.id === 'llm1')!.data.config!;
    renderWithStore(
      <div style={{ width: 800, height: 600 }}>
        <ReactFlowProvider>
          <IssuesProvider>
            <Canvas />
          </IssuesProvider>
        </ReactFlowProvider>
      </div>,
      { store },
    );
    await screen.findByText('Draft escalation');
    const before = document.body.innerHTML.length;
    act(() => store.getState().updateNodeConfig('llm1', { provider: 1 }));
    expect(document.body.innerHTML.length).not.toBe(before);
    act(() => store.getState().updateNodeConfig('llm1', good));
    expect(document.body.innerHTML.length).toBe(before);
  });
});
