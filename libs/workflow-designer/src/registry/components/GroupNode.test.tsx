import { act, fireEvent, render, screen } from '@testing-library/react';
import { ReactFlow, ReactFlowProvider, type Node } from '@xyflow/react';

import { NodeActionsContext, type NodeActions } from '../issues';
import { GroupNode } from './GroupNode';

const nodeTypes = { group: GroupNode };

function renderGroup(title = '', actions: Partial<NodeActions> = {}) {
  const nodes: Node[] = [
    {
      id: 'g1',
      type: 'group',
      position: { x: 0, y: 0 },
      width: 200,
      height: 120,
      data: { annotation: { id: 'g1', kind: 'group', title, color: 'blue' } },
    },
  ];
  const value: NodeActions = {
    focusNode: vi.fn(),
    showInProblems: vi.fn(),
    updateAnnotation: vi.fn(),
    ...actions,
  };
  render(
    <ReactFlowProvider>
      <NodeActionsContext.Provider value={value}>
        <div style={{ width: 800, height: 600 }}>
          <ReactFlow nodes={nodes} edges={[]} nodeTypes={nodeTypes} />
        </div>
      </NodeActionsContext.Provider>
    </ReactFlowProvider>,
  );
  return value;
}

const wrapper = () => document.querySelector<HTMLElement>('.react-flow__node[data-id="g1"]')!;

describe('GroupNode', () => {
  it('enters edit mode on Enter while the node itself (reached by Tab, not clicked) has focus', () => {
    renderGroup('Triage');
    act(() => wrapper().focus());
    expect(wrapper()).toHaveFocus();
    fireEvent.keyDown(wrapper(), { key: 'Enter' });
    const input = screen.getByLabelText('Group title');
    expect(input).toHaveValue('Triage');
  });

  it('still enters edit mode on double-click', () => {
    renderGroup('Triage');
    fireEvent.doubleClick(screen.getByText('Triage'));
    expect(screen.getByLabelText('Group title')).toHaveValue('Triage');
  });

  it('Escape cancels without committing, Enter in the input commits', () => {
    const actions = renderGroup('Triage');
    act(() => wrapper().focus());
    fireEvent.keyDown(wrapper(), { key: 'Enter' });
    const input = screen.getByLabelText('Group title');
    fireEvent.change(input, { target: { value: 'Scratch' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByLabelText('Group title')).toBeNull();
    expect(actions.updateAnnotation).not.toHaveBeenCalled();
    expect(screen.getByText('Triage')).toBeInTheDocument();

    act(() => wrapper().focus());
    fireEvent.keyDown(wrapper(), { key: 'Enter' });
    fireEvent.change(screen.getByLabelText('Group title'), { target: { value: 'Renamed' } });
    fireEvent.keyDown(screen.getByLabelText('Group title'), { key: 'Enter' });
    expect(actions.updateAnnotation).toHaveBeenCalledWith('g1', { title: 'Renamed' });
  });

  it('falls back to "Untitled group" for an empty title', () => {
    renderGroup('');
    expect(screen.getByText('Untitled group')).toBeInTheDocument();
  });

  it('ignores Enter without an actions provider (read-only)', () => {
    const nodes: Node[] = [
      {
        id: 'g1',
        type: 'group',
        position: { x: 0, y: 0 },
        width: 200,
        height: 120,
        data: { annotation: { id: 'g1', kind: 'group', title: 'Triage', color: 'blue' } },
      },
    ];
    render(
      <ReactFlowProvider>
        <div style={{ width: 800, height: 600 }}>
          <ReactFlow nodes={nodes} edges={[]} nodeTypes={nodeTypes} />
        </div>
      </ReactFlowProvider>,
    );
    act(() => wrapper().focus());
    fireEvent.keyDown(wrapper(), { key: 'Enter' });
    expect(screen.queryByLabelText('Group title')).toBeNull();
  });
});

describe('GroupNode unchanged edits', () => {
  it('ignores other keys and does not report an unchanged value on blur', () => {
    const actions = renderGroup('Triage');
    act(() => wrapper().focus());
    fireEvent.keyDown(wrapper(), { key: 'Enter' });
    const field = screen.getByLabelText('Group title');
    fireEvent.keyDown(field, { key: 'a' });
    expect(field).toBeInTheDocument();
    fireEvent.blur(field);
    expect(screen.queryByLabelText('Group title')).toBeNull();
    expect(actions.updateAnnotation).not.toHaveBeenCalled();
  });
});

describe('GroupNode edge cases', () => {
  function renderRaw(annotation: object, actions: NodeActions | undefined) {
    const nodes: Node[] = [
      {
        id: 'g1',
        type: 'group',
        position: { x: 0, y: 0 },
        width: 200,
        height: 120,
        data: { annotation },
      },
    ];
    const tree = (value: NodeActions | undefined) => (
      <ReactFlowProvider>
        <NodeActionsContext.Provider value={value}>
          <div style={{ width: 800, height: 600 }}>
            <ReactFlow nodes={nodes} edges={[]} nodeTypes={nodeTypes} />
          </div>
        </NodeActionsContext.Provider>
      </ReactFlowProvider>
    );
    const utils = render(tree(actions));
    return { rerender: (value: NodeActions | undefined) => utils.rerender(tree(value)) };
  }

  it('shows the empty state when the stored annotation is of another kind', () => {
    renderRaw({ id: 'g1', kind: 'note', text: 'x', color: 'yellow' }, undefined);
    expect(screen.getByText('Untitled group')).toBeInTheDocument();
  });

  it('commits without error when the actions provider disappears mid-edit', () => {
    const actions: NodeActions = {
      focusNode: vi.fn(),
      showInProblems: vi.fn(),
      updateAnnotation: vi.fn(),
    };
    const { rerender } = renderRaw(
      { id: 'g1', kind: 'group', title: 'old', color: 'blue' },
      actions,
    );
    act(() => wrapper().focus());
    fireEvent.keyDown(wrapper(), { key: 'Enter' });
    const field = screen.getByLabelText('Group title');
    fireEvent.change(field, { target: { value: 'new' } });
    rerender(undefined);
    fireEvent.blur(screen.getByLabelText('Group title'));
    expect(screen.queryByLabelText('Group title')).toBeNull();
    expect(actions.updateAnnotation).not.toHaveBeenCalled();
  });
});
