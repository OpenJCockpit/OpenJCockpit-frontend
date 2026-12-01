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

describe('NoteNode unchanged edits', () => {
  it('ignores other keys and does not report an unchanged value on blur', () => {
    const actions = renderNote('old');
    act(() => wrapper().focus());
    fireEvent.keyDown(wrapper(), { key: 'Enter' });
    const field = screen.getByLabelText('Note text');
    fireEvent.keyDown(field, { key: 'a' });
    expect(field).toBeInTheDocument();
    fireEvent.blur(field);
    expect(screen.queryByLabelText('Note text')).toBeNull();
    expect(actions.updateAnnotation).not.toHaveBeenCalled();
  });
});

describe('NoteNode edge cases', () => {
  function renderRaw(annotation: object, actions: NodeActions | undefined) {
    const nodes: Node[] = [
      {
        id: 'n1',
        type: 'note',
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
    renderRaw({ id: 'n1', kind: 'group', title: 'x', color: 'blue' }, undefined);
    expect(screen.getByText('Double-click to write a note')).toBeInTheDocument();
  });

  it('commits without error when the actions provider disappears mid-edit', () => {
    const actions: NodeActions = {
      focusNode: vi.fn(),
      showInProblems: vi.fn(),
      updateAnnotation: vi.fn(),
    };
    const { rerender } = renderRaw(
      { id: 'n1', kind: 'note', text: 'old', color: 'yellow' },
      actions,
    );
    act(() => wrapper().focus());
    fireEvent.keyDown(wrapper(), { key: 'Enter' });
    const field = screen.getByLabelText('Note text');
    fireEvent.change(field, { target: { value: 'new' } });
    rerender(undefined);
    fireEvent.blur(screen.getByLabelText('Note text'));
    expect(screen.queryByLabelText('Note text')).toBeNull();
    expect(actions.updateAnnotation).not.toHaveBeenCalled();
  });
});
