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
    fireEvent.doubleClick(document.querySelector('.group-box__title')!);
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
    expect(document.querySelector('.group-box__title')).toHaveTextContent('Triage');

    act(() => wrapper().focus());
    fireEvent.keyDown(wrapper(), { key: 'Enter' });
    fireEvent.change(screen.getByLabelText('Group title'), { target: { value: 'Renamed' } });
    fireEvent.keyDown(screen.getByLabelText('Group title'), { key: 'Enter' });
    expect(actions.updateAnnotation).toHaveBeenCalledWith('g1', { title: 'Renamed' });
  });

  it('falls back to "Untitled group" for an empty title', () => {
    renderGroup('');
    expect(document.querySelector('.group-box__title')).toHaveTextContent('Untitled group');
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
