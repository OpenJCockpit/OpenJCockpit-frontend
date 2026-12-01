import { act, render, screen } from '@testing-library/react';
import { ReactFlow, ReactFlowProvider } from '@xyflow/react';

import { nodeTypes } from '../registry';
import { IssuesProvider } from './IssuesProvider';
import { useWorkflowStore, workflowStore } from './useWorkflowStore';

function Canvas() {
  const nodes = useWorkflowStore((s) => s.nodes);
  return <ReactFlow nodes={nodes} nodeTypes={nodeTypes} edges={[]} />;
}

describe('IssuesProvider', () => {
  it('shows a node issue and clears it once the config is fixed', async () => {
    const good = workflowStore.getState().nodes.find((n) => n.id === 'llm1')!.data.config!;
    render(
      <div style={{ width: 800, height: 600 }}>
        <ReactFlowProvider>
          <IssuesProvider>
            <Canvas />
          </IssuesProvider>
        </ReactFlowProvider>
      </div>
    );
    await screen.findByText('Draft escalation');
    const before = document.body.innerHTML.length;
    act(() => workflowStore.getState().updateNodeConfig('llm1', { provider: 1 }));
    expect(document.body.innerHTML.length).not.toBe(before);
    act(() => workflowStore.getState().updateNodeConfig('llm1', good));
    expect(document.body.innerHTML.length).toBe(before);
  });
});
