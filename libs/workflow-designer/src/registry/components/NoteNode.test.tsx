import { act, fireEvent, render, screen } from '@testing-library/react';
import { ReactFlow, ReactFlowProvider, type Node } from '@xyflow/react';

import { NodeActionsContext, type NodeActions } from '../issues';
import { NoteNode } from './NoteNode';

const nodeTypes = { note: NoteNode };

function renderNote(text = '', actions: Partial<NodeActions> = {}) {
  const nodes: Node[] = [
    {
      id: 'n1',
      type: 'note',
      position: { x: 0, y: 0 },
      width: 200,
      height: 120,
      data: { annotation: { id: 'n1', kind: 'note', text, color: 'yellow' } },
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

const wrapper = () => document.querySelector<HTMLElement>('.react-flow__node[data-id="n1"]')!;

describe('NoteNode', () => {
  it('enters edit mode on Enter while the node itself (reached by Tab, not clicked) has focus', () => {
    renderNote('Retries live in the caller.');
    act(() => wrapper().focus());
    expect(wrapper()).toHaveFocus();
    fireEvent.keyDown(wrapper(), { key: 'Enter' });
    expect(screen.getByLabelText('Note text')).toHaveValue('Retries live in the caller.');
  });

  it('still enters edit mode on double-click', () => {
    renderNote('Retries live in the caller.');
    fireEvent.doubleClick(document.querySelector('[data-annotation="note"]')!);
    expect(screen.getByLabelText('Note text')).toHaveValue('Retries live in the caller.');
  });

  it('Escape commits the draft', () => {
    const actions = renderNote('old');
    act(() => wrapper().focus());
    fireEvent.keyDown(wrapper(), { key: 'Enter' });
    const area = screen.getByLabelText('Note text');
    fireEvent.change(area, { target: { value: 'new' } });
    fireEvent.keyDown(area, { key: 'Escape' });
    expect(screen.queryByLabelText('Note text')).toBeNull();
    expect(actions.updateAnnotation).toHaveBeenCalledWith('n1', { text: 'new' });
  });

  it('shows the empty-state prompt and ignores Enter without an actions provider (read-only)', () => {
    const nodes: Node[] = [
      {
        id: 'n1',
        type: 'note',
        position: { x: 0, y: 0 },
        width: 200,
        height: 120,
        data: { annotation: { id: 'n1', kind: 'note', text: '', color: 'yellow' } },
      },
    ];
    render(
      <ReactFlowProvider>
        <div style={{ width: 800, height: 600 }}>
          <ReactFlow nodes={nodes} edges={[]} nodeTypes={nodeTypes} />
        </div>
      </ReactFlowProvider>,
    );
    expect(document.querySelector('[data-annotation="note"]')).toHaveTextContent(
      'Double-click to write a note',
    );
    act(() => wrapper().focus());
    fireEvent.keyDown(wrapper(), { key: 'Enter' });
    expect(screen.queryByLabelText('Note text')).toBeNull();
  });
});
