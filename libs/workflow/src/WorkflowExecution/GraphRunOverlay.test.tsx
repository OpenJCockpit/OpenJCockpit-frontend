import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { render } from '../testUtils/render';
import { GraphRunEvents } from './GraphRunEvents';
import { GraphRunOverlay } from './GraphRunOverlay';

const GRAPH = {
  nodes: [
    { id: 'input', type: 'input', config: {} },
    { id: 'a', type: 'agent', label: 'Analyst', config: {} },
    { id: 'review', type: 'approval', config: {} },
    { id: 'b', type: 'agent', config: {} },
  ],
  edges: [
    { id: 'e1', source: { node: 'input' }, target: { node: 'a' } },
    { id: 'e2', source: { node: 'a' }, target: { node: 'review' } },
    { id: 'e3', source: { node: 'review', port: 'changes' }, target: { node: 'a' } },
    { id: 'e4', source: { node: 'review', port: 'approved' }, target: { node: 'b' } },
  ],
};

describe('GraphRunOverlay', () => {
  it('paints every node by its run state and shows the round count of a looped node', () => {
    render(
      <GraphRunOverlay
        graph={GRAPH}
        nodeStates={{
          input: { status: 'OK', iteration: 1 },
          a: { status: 'RUNNING', iteration: 3 },
          review: { status: 'AWAITING_APPROVAL', iteration: 2 },
        }}
      />,
    );

    const list = screen.getByRole('list', { name: 'Graph run, node by node' });
    const card = (id: string) => list.querySelector(`[data-node-id="${id}"]`) as HTMLElement;
    expect(card('input')).toHaveAttribute('data-status', 'OK');
    expect(within(card('a')).getByText('Analyst')).toBeInTheDocument();
    expect(card('a')).toHaveAttribute('data-status', 'RUNNING');
    expect(card('a')).toHaveTextContent('Running ×3');
    expect(card('review')).toHaveTextContent('Awaiting approval ×2');
    expect(card('review')).toHaveTextContent('→ ↺ Analyst, b');
    expect(card('b')).toHaveAttribute('data-status', 'PENDING');
    expect(card('b')).not.toHaveTextContent('×');
  });

  it('renders nothing until the graph is known', () => {
    const { container } = render(<GraphRunOverlay graph={undefined} nodeStates={{}} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows an unknown status as received', () => {
    render(
      <GraphRunOverlay graph={GRAPH} nodeStates={{ a: { status: 'PAUSED', iteration: 1 } }} />,
    );
    expect(screen.getByText('PAUSED')).toBeInTheDocument();
  });
});

describe('GraphRunEvents', () => {
  const event = (agentId: string, title: string, nodeId?: string, iteration?: number) => ({
    timestamp: '2026-01-01T10:00:00Z',
    agentId,
    title,
    status: 'OK',
    evidenceRef: '',
    nodeId,
    iteration,
  });

  it('lists the events of each node round under its own heading', () => {
    render(
      <GraphRunEvents
        events={[
          event('a#1', 'first draft', 'a', 1),
          event('a#2', 'second draft', 'a', 2),
          event('workflow-orb', 'orb started'),
          { ...event('b', 'no iteration', 'b') },
        ]}
      />,
    );

    expect(screen.getByRole('heading', { name: 'a · round 1' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'a · round 2' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Run' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'b · round 1' })).toBeInTheDocument();
    expect(screen.getByText(/second draft/)).toBeInTheDocument();
  });

  it('says it is waiting when there are no events yet', () => {
    render(<GraphRunEvents events={[]} />);
    expect(screen.getByText('// waiting for agent output…')).toBeInTheDocument();
  });
});
