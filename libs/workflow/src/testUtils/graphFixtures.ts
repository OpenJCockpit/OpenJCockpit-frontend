import type { WorkflowGraph } from '@openjcockpit/api';

/** A chain graph (input, one agent node per reference, output). Agent node ids are `agent_1`, `agent_2`, … */
export function chainGraph(agentRefs: string[]): WorkflowGraph {
  const ids = agentRefs.map((_, i) => `agent_${i + 1}`);
  const order = ['input', ...ids, 'output'];
  return {
    schemaVersion: 2,
    id: 'wf',
    name: 'WF',
    nodes: [
      { id: 'input', type: 'input', config: {} },
      ...agentRefs.map((agentRef, i) => ({ id: ids[i], type: 'agent', config: { agentRef } })),
      { id: 'output', type: 'output', config: {} },
    ],
    edges: order.slice(1).map((to, i) => ({
      id: `e${i}`,
      source: { node: order[i] },
      target: { node: to },
    })),
  };
}
