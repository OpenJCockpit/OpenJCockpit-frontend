// @vitest-environment node
import { createWorkflowStore } from './createWorkflowStore';
import { selectIssueCounts, selectNodeById, selectSelectedNodeId } from './selectors';

describe('selectors', () => {
  it('selectSelectedNodeId needs exactly one selected node', () => {
    const store = createWorkflowStore();
    const a = store.getState().addNode('input', { x: 0, y: 0 })!;
    expect(selectSelectedNodeId(store.getState())).toBe(a);
    const b = store.getState().addNode('output', { x: 0, y: 0 })!;
    store.getState().selectNodes([a, b]);
    expect(selectSelectedNodeId(store.getState())).toBeUndefined();
    store.getState().clearSelection();
    expect(selectSelectedNodeId(store.getState())).toBeUndefined();
  });

  it('selectIssueCounts counts by level', () => {
    const store = createWorkflowStore();
    store.setState({
      issues: [
        { level: 'error', code: 'a', message: '' },
        { level: 'warning', code: 'b', message: '' },
        { level: 'warning', code: 'c', message: '' },
      ],
    });
    expect(selectIssueCounts(store.getState())).toEqual({ errors: 1, warnings: 2 });
  });

  it('selectNodeById keeps identity across an unrelated change', () => {
    const store = createWorkflowStore();
    const a = store.getState().addNode('input', { x: 0, y: 0 })!;
    const b = store.getState().addNode('output', { x: 0, y: 0 })!;
    const before = selectNodeById(a)(store.getState());
    store
      .getState()
      .onNodesChange([{ type: 'position', id: b, position: { x: 5, y: 5 }, dragging: true }]);
    expect(selectNodeById(a)(store.getState())).toBe(before);
  });
});
