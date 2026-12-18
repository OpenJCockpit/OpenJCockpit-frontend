import { describe, expect, it } from 'vitest';
import { graphAgentNodes } from './graphAgents';

const agent = (id: string, agentRef: string) => ({ id, type: 'agent', config: { agentRef } });
const edge = (from: string, to: string) => ({
  id: `${from}-${to}`,
  source: { node: from },
  target: { node: to },
});

describe('graphAgentNodes', () => {
  it('is empty without a graph or nodes', () => {
    expect(graphAgentNodes(undefined)).toEqual([]);
    expect(graphAgentNodes(null)).toEqual([]);
    expect(graphAgentNodes({})).toEqual([]);
  });

  it('keeps only agent nodes that name an agent', () => {
    const graph = {
      nodes: [
        { id: 'in', type: 'input', config: {} },
        agent('a', 'local:planner'),
        { id: 'blank', type: 'agent', config: { agentRef: '' } },
      ],
      edges: [],
    };
    expect(graphAgentNodes(graph)).toEqual([{ nodeId: 'a', agentRef: 'local:planner' }]);
  });

  it('orders agents by their edges rather than by the stored order', () => {
    const graph = {
      nodes: [agent('c', 'local:c'), agent('a', 'local:a'), agent('b', 'local:b')],
      edges: [edge('a', 'b'), edge('b', 'c')],
    };
    expect(graphAgentNodes(graph).map((n) => n.nodeId)).toEqual(['a', 'b', 'c']);
  });

  it('keeps the stored order for independent branches and places a cycle last', () => {
    const graph = {
      nodes: [
        agent('x', 'local:x'),
        agent('y', 'local:y'),
        agent('p', 'local:p'),
        agent('q', 'local:q'),
      ],
      edges: [edge('p', 'q'), edge('q', 'p')],
    };
    expect(graphAgentNodes(graph).map((n) => n.nodeId)).toEqual(['x', 'y', 'p', 'q']);
  });
});
