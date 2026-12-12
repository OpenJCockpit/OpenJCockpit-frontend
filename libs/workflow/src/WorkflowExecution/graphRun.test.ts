import { describe, expect, it } from 'vitest';
import type { AgentEvent } from '@openjcockpit/api';
import { buildGraphRun, groupEventsByNode } from './graphRun';

const node = (id: string, type: string, label?: string) => ({ id, type, label, config: {} });
const edge = (source: string, target: string) => ({
  id: `${source}-${target}`,
  source: { node: source },
  target: { node: target },
});

const GRAPH = {
  nodes: [
    node('input', 'input'),
    node('a', 'agent', 'Analyst'),
    node('review', 'approval'),
    node('b', 'agent'),
    node('c', 'agent'),
    node('out', 'output'),
    node('stray', 'agent'),
  ],
  edges: [
    edge('input', 'a'),
    edge('a', 'review'),
    edge('review', 'a'), // loop back
    edge('review', 'b'),
    edge('review', 'c'),
    edge('b', 'out'),
    edge('c', 'out'),
  ],
};

describe('buildGraphRun', () => {
  it('lays nodes out in layers, one after the latest node that feeds them', () => {
    const layers = buildGraphRun(GRAPH, undefined);

    expect(layers.map((layer) => layer.map((n) => n.id))).toEqual([
      ['input', 'stray'],
      ['a'],
      ['review'],
      ['b', 'c'],
      ['out'],
    ]);
  });

  it('paints nodes from the run state and marks a loop edge', () => {
    const layers = buildGraphRun(GRAPH, {
      a: { status: 'OK', iteration: 2 },
      review: { status: 'AWAITING_APPROVAL', iteration: 2 },
    });
    const byId = new Map(layers.flat().map((n) => [n.id, n]));

    expect(byId.get('a')).toMatchObject({ label: 'Analyst', status: 'OK', iteration: 2 });
    expect(byId.get('b')).toMatchObject({ label: 'b', status: 'PENDING', iteration: 0 });
    expect(byId.get('review')!.next).toEqual([
      { id: 'a', loop: true },
      { id: 'b', loop: false },
      { id: 'c', loop: false },
    ]);
  });

  it('copes with a missing graph, odd documents and edges to unknown nodes', () => {
    expect(buildGraphRun(undefined, undefined)).toEqual([]);
    expect(buildGraphRun({ nodes: 'x', edges: null }, undefined)).toEqual([]);
    const layers = buildGraphRun(
      {
        nodes: [node('a', 'agent')],
        edges: [edge('a', 'ghost'), edge('ghost', 'a'), 'junk', { source: 1 }],
      },
      undefined,
    );
    expect(layers.flat().map((n) => n.id)).toEqual(['a']);
  });
});

const event = (agentId: string, nodeId?: string, iteration?: number): AgentEvent => ({
  timestamp: '2026-01-01T10:00:00Z',
  agentId,
  title: agentId,
  status: 'OK',
  evidenceRef: '',
  nodeId,
  iteration,
});

describe('groupEventsByNode', () => {
  it('groups by node and iteration in order of first appearance', () => {
    const groups = groupEventsByNode([
      event('a#1', 'a', 1),
      event('review#1', 'review', 1),
      event('a#1', 'a', 1),
      event('a#2', 'a', 2),
      event('workflow-orb'),
      event('x', 'x'),
    ]);

    expect(groups.map((g) => [g.key, g.events.length])).toEqual([
      ['a#1', 2],
      ['review#1', 1],
      ['a#2', 1],
      ['run', 1],
      ['x#1', 1],
    ]);
    expect(groups[3]).toMatchObject({ nodeId: null, iteration: null });
  });
});
