import { render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { ReactFlowProvider, type Edge } from '@xyflow/react';

import { IssuesContext } from '../issues';
import { UnknownNode } from './UnknownNode';

function renderNode(edges: Edge[], config: unknown = { secret: 'keepme' }) {
  const props = { id: 'n1', type: 'mystery', data: { config, join: 'any' } } as never;
  return render(
    <ReactFlowProvider
      initialNodes={[{ id: 'n1', position: { x: 0, y: 0 }, data: {} }]}
      initialEdges={edges}
    >
      <UnknownNode {...(props as object as Parameters<typeof UnknownNode>[0])} />
    </ReactFlowProvider>,
  );
}

const ids = (c: HTMLElement) =>
  [...c.querySelectorAll('.react-flow__handle')].map((h) => h.getAttribute('data-handleid'));

describe('UnknownNode', () => {
  it('shows the type and default in/out handles', () => {
    const { container } = renderNode([]);
    expect(screen.getByText(/mystery/)).toBeInTheDocument();
    expect(ids(container)).toEqual(['in', 'out']);
  });

  it('adds handles for custom port ids used by connected edges', () => {
    const { container } = renderNode([
      { id: 'e1', source: 'n1', sourceHandle: 'x.y', target: 'z' },
      { id: 'e2', source: 'a', target: 'n1', targetHandle: 'custom' },
    ]);
    expect(ids(container)).toEqual(['in', 'custom', 'out', 'x.y']);
  });

  it('maps edges without handle ids onto the default in/out handles', () => {
    const { container } = renderNode([
      { id: 'e1', source: 'n1', target: 'z' },
      { id: 'e2', source: 'a', target: 'n1' },
    ]);
    expect(ids(container)).toEqual(['in', 'out']);
  });

  it('keeps config collapsed and unmodified', () => {
    const config = { secret: 'keepme' };
    const { container } = renderNode([], config);
    expect(container.querySelector('details')).not.toHaveAttribute('open');
    expect(config).toEqual({ secret: 'keepme' });
  });
});

describe('UnknownNode badge', () => {
  it('shows the badge for its issues', () => {
    render(
      <ReactFlowProvider
        initialNodes={[{ id: 'n1', position: { x: 0, y: 0 }, data: {} }]}
        initialEdges={[]}
      >
        <IssuesContext.Provider
          value={
            new Map([['n1', [{ level: 'warning', code: 'node.type-unknown', message: 'Unknown' }]]])
          }
        >
          <UnknownNode
            {...({
              id: 'n1',
              type: 'mystery',
              data: { config: {}, join: 'any' },
            } as unknown as ComponentProps<typeof UnknownNode>)}
          />
        </IssuesContext.Provider>
      </ReactFlowProvider>,
    );
    expect(screen.getByRole('img', { name: '1 warning' })).toBeInTheDocument();
  });
});
