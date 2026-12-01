import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReactFlowProvider, type Node } from '@xyflow/react';

import type { ValidationIssue } from '@openjcockpit/workflow-designer-core';
import { IssuesContext, NodeActionsContext, type NodeActions } from '../issues';
import { NodeBadge } from './NodeBadge';

const warn = (code: string, path?: string): ValidationIssue => ({
  level: 'warning',
  code,
  message: `Message ${code}`,
  ...(path ? { path } : {}),
});

function renderBadge(
  issues: ValidationIssue[],
  actions?: NodeActions,
  nodes: Node[] = [{ id: 'n1', position: { x: 0, y: 0 }, data: {} }],
) {
  return render(
    <ReactFlowProvider initialNodes={nodes} initialEdges={[]}>
      <NodeActionsContext.Provider value={actions}>
        <IssuesContext.Provider value={new Map([['n1', issues]])}>
          <button type="button">outside</button>
          <NodeBadge nodeId="n1" />
        </IssuesContext.Provider>
      </NodeActionsContext.Provider>
    </ReactFlowProvider>,
  );
}

const actions = (): NodeActions => ({
  focusNode: vi.fn(),
  showInProblems: vi.fn(),
  updateAnnotation: vi.fn(),
});

describe('NodeBadge', () => {
  it('renders nothing while the node is being dragged', () => {
    renderBadge([warn('a')], undefined, [
      { id: 'n1', position: { x: 0, y: 0 }, data: {}, dragging: true },
    ]);
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('closes the popover on mouse leave and when focus leaves it, but not when focus moves inside', async () => {
    const user = userEvent.setup();
    renderBadge([warn('a', 'config.x'), warn('b')], actions());
    const badge = screen.getByRole('button', { name: '2 warnings' });

    await user.hover(badge);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('config.x')).toBeInTheDocument();
    await user.unhover(badge);
    expect(screen.queryByRole('dialog')).toBeNull();

    await user.tab();
    await user.tab();
    expect(badge).toHaveFocus();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Show in Problems' })).toHaveFocus();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'outside' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('ignores Escape while closed and lets it propagate', () => {
    const onKeyDown = vi.fn();
    render(
      // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- test probe for event propagation
      <div onKeyDown={onKeyDown}>
        <ReactFlowProvider
          initialNodes={[{ id: 'n1', position: { x: 0, y: 0 }, data: {} }]}
          initialEdges={[]}
        >
          <NodeActionsContext.Provider value={actions()}>
            <IssuesContext.Provider value={new Map([['n1', [warn('a')]]])}>
              <NodeBadge nodeId="n1" />
            </IssuesContext.Provider>
          </NodeActionsContext.Provider>
        </ReactFlowProvider>
      </div>,
    );
    fireEvent.keyDown(screen.getByRole('button', { name: '1 warning' }), { key: 'Escape' });
    expect(onKeyDown).toHaveBeenCalled();
  });

  it('summarises issues beyond the visible top list', async () => {
    renderBadge(
      Array.from({ length: 7 }, (_, i) => warn(`c${i}`)),
      actions(),
    );
    await userEvent.hover(screen.getByRole('button', { name: '7 warnings' }));
    expect(screen.getByText('and 2 more')).toBeInTheDocument();
  });
});
