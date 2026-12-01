// @vitest-environment node
import { createWorkflowStore } from './createWorkflowStore';
import type { AppNode } from '@openjcockpit/workflow-designer-core';
import {
  sameGraphNodes,
  selectDirty,
  selectEdges,
  selectIssues,
  selectNodes,
  selectViewport,
  selectWorkflowMeta,
  selectIssueCounts,
  selectNodeById,
  selectSelectedNodeId,
  selectAnnotationData,
  selectHasErrors,
  selectNodeData,
  selectNodeType,
  selectSelectedCount,
  selectSelectedFragment,
  selectVariableUsage,
} from './selectors';
import type { WorkflowStore } from './types';

const wfNode = (id: string, type: string | undefined, config: unknown, extra = {}) =>
  ({
    id,
    type,
    position: { x: 0, y: 0 },
    data: { label: id, config },
    ...extra,
  }) as unknown as AppNode;

const note = (id: string, extra = {}) =>
  ({
    id,
    type: 'note',
    position: { x: 0, y: 0 },
    data: { annotation: { id, kind: 'note', text: '', color: 'yellow' } },
    ...extra,
  }) as unknown as AppNode;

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

  it('selectHasErrors is true only for an error-level issue', () => {
    const store = createWorkflowStore();
    store.setState({ issues: [{ level: 'warning', code: 'w', message: '' }] });
    expect(selectHasErrors(store.getState())).toBe(false);
    store.setState({ issues: [{ level: 'error', code: 'e', message: '' }] });
    expect(selectHasErrors(store.getState())).toBe(true);
  });

  it('selectNodeData, selectAnnotationData and selectNodeType tell node kinds apart', () => {
    const state = { nodes: [wfNode('a', 'llm', {}), note('n')] } as unknown as WorkflowStore;
    expect(selectNodeData('a')(state)).toMatchObject({ label: 'a' });
    expect(selectNodeData('n')(state)).toBeUndefined();
    expect(selectNodeData('missing')(state)).toBeUndefined();
    expect(selectAnnotationData('n')(state)).toMatchObject({ annotation: { kind: 'note' } });
    expect(selectAnnotationData('a')(state)).toBeUndefined();
    expect(selectAnnotationData('missing')(state)).toBeUndefined();
    expect(selectNodeType('a')(state)).toBe('llm');
    expect(selectNodeType('missing')(state)).toBeUndefined();
  });

  it('selectSelectedCount counts selected nodes', () => {
    const state = {
      nodes: [wfNode('a', 'llm', {}, { selected: true }), wfNode('b', 'llm', {})],
    } as unknown as WorkflowStore;
    expect(selectSelectedCount(state)).toBe(1);
  });

  it('selectSelectedFragment copies notes with their size and survives a node without a type', () => {
    const state = {
      nodes: [
        wfNode('a', undefined, {}, { selected: true }),
        note('n', { selected: true, width: 120, height: 80 }),
      ],
      edges: [],
    } as unknown as WorkflowStore;
    const { nodes } = selectSelectedFragment(state);
    expect(nodes[0]).toMatchObject({ id: 'a', type: '' });
    expect(nodes[0]).not.toHaveProperty('width');
    expect(nodes[1]).toMatchObject({ id: 'n', width: 120, height: 80 });
  });
});

describe('plain field selectors', () => {
  it('read the matching part of the state', () => {
    const store = createWorkflowStore();
    store.getState().onViewportChange({ x: 1, y: 2, zoom: 3 });
    const s = store.getState();
    expect(selectNodes(s)).toBe(s.nodes);
    expect(selectEdges(s)).toBe(s.edges);
    expect(selectIssues(s)).toBe(s.issues);
    expect(selectDirty(s)).toBe(s.dirty);
    expect(selectViewport(s)).toEqual({ x: 1, y: 2, zoom: 3 });
    expect(selectWorkflowMeta(s)).toEqual({ id: s.id, name: s.name, description: s.description });
  });
});

describe('selectVariableUsage', () => {
  const llm = (id: string, prompt: string, systemPrompt?: string) =>
    wfNode(id, 'llm', { provider: 'anthropic', model: 'm', prompt, systemPrompt });

  it('lists each field once per node and skips what it cannot read', () => {
    const nodes = [
      llm('a', '{{$vars.tone}} and {{$vars.tone}}', 'be {{$vars.tone}}'),
      llm('b', '{{$vars.tone}} {{$vars}} {{input1.x}}'),
      wfNode('c', undefined, {}),
      wfNode('d', 'mystery', {}),
      wfNode('e', 'llm', {}),
      note('n'),
    ];
    const usage = selectVariableUsage({ nodes });
    expect([...usage.keys()]).toEqual(['tone']);
    expect(usage.get('tone')).toEqual([
      { nodeId: 'a', path: 'systemPrompt' },
      { nodeId: 'a', path: 'prompt' },
      { nodeId: 'b', path: 'prompt' },
    ]);
  });
});

describe('sameGraphNodes', () => {
  const a = wfNode('a', 'llm', {});
  const b = wfNode('b', 'llm', {});

  it('is equal for the same array, or nodes that differ only in position', () => {
    expect(sameGraphNodes([a], [a])).toBe(true);
    expect(sameGraphNodes([a, b], [{ ...a, position: { x: 9, y: 9 } }, b])).toBe(true);
  });

  it('differs by length, id, type or data', () => {
    expect(sameGraphNodes([a], [a, b])).toBe(false);
    expect(sameGraphNodes([a], [b])).toBe(false);
    expect(sameGraphNodes([a], [{ ...a, type: 'tool' }])).toBe(false);
    expect(sameGraphNodes([a], [wfNode('a', 'llm', {})])).toBe(false);
  });
});
