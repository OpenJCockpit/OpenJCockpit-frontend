// @vitest-environment node
import { fixtureDefinition } from '@openjcockpit/workflow-designer-core/testing';
const triageFixture = fixtureDefinition();
import { registry } from '../registry';
import * as schema from '@openjcockpit/workflow-designer-core';
import {
  fromDefinition,
  validateWorkflow,
  WorkflowSchema,
} from '@openjcockpit/workflow-designer-core';
import { createWorkflowStore } from './createWorkflowStore';
import { selectSelectedFragment, selectVariableUsage } from './selectors';

const doc = () => WorkflowSchema.parse(structuredClone(triageFixture));
const demo = () => createWorkflowStore(fromDefinition(doc()));
const jevConfig = (store: ReturnType<typeof demo>) =>
  store.getState().nodes.find((n) => n.id === 'jev1')!.data.config!;

function withOptions(config: Record<string, unknown>, ids: string[]) {
  const c = structuredClone(config) as { questions: { criteria: { options: unknown[] } }[] };
  c.questions[0]!.criteria.options = ids.map((id) => ({ id, label: id }));
  return c as unknown as Record<string, unknown>;
}

describe('initial state', () => {
  it('blank store is empty and clean', () => {
    const s = createWorkflowStore().getState();
    expect(s.nodes).toEqual([]);
    expect(s.dirty).toBe(false);
  });

  it('computes issues for the initial document', () => {
    const s = createWorkflowStore(fromDefinition({ ...doc(), nodes: [], edges: [] })).getState();
    expect(s.issues.length).toBeGreaterThan(0);
  });
});

describe('addNode with a config', () => {
  it('merges over the defaults without mutating them', () => {
    const store = createWorkflowStore();
    const questions = [{ id: 'question', type: 'noul', instructions: '' }];
    const id = store.getState().addNode('jev', { x: 0, y: 0 }, { questions })!;
    const config = store.getState().nodes.find((n) => n.id === id)!.data.config!;
    expect(config).toEqual({ model: 'jev-latest', state: '', questions });
    expect(config.questions).not.toBe(questions);
    expect((registry.get('jev')!.def.defaultConfig as { questions: unknown[] }).questions).toEqual(
      [],
    );
  });
});

describe('addNode', () => {
  it('adds with cloned defaults, selects it, and sets dirty', () => {
    const store = demo();
    const id = store.getState().addNode('llm', { x: 1, y: 2 })!;
    expect(id).toBe('llm2');
    const node = store.getState().nodes.find((n) => n.id === id)!;
    expect(node.selected).toBe(true);
    expect(store.getState().nodes.filter((n) => n.selected)).toHaveLength(1);
    expect(node.data.config!).toEqual(registry.get('llm')!.def.defaultConfig);
    expect(node.data.config!).not.toBe(registry.get('llm')!.def.defaultConfig);
    expect(store.getState().dirty).toBe(true);
  });

  it('returns undefined for an unknown type and changes nothing', () => {
    const store = demo();
    const before = store.getState();
    expect(store.getState().addNode('mystery', { x: 0, y: 0 })).toBeUndefined();
    expect(store.getState().addNode('mystery', { x: 0, y: 0 }, { a: 1 })).toBeUndefined();
    expect(store.getState().nodes).toBe(before.nodes);
  });
});

describe('updateNodeConfig', () => {
  it('stores an invalid config as given and reports a node issue', () => {
    const store = demo();
    store.getState().updateNodeConfig('llm1', { provider: 1 });
    expect(store.getState().nodes.find((n) => n.id === 'llm1')!.data.config!).toEqual({
      provider: 1,
    });
    expect(store.getState().issues.some((i) => i.nodeId === 'llm1')).toBe(true);
  });
});

describe('dangling edges', () => {
  it('flags, keeps, and un-flags edges, preserving identity of the rest', () => {
    const store = demo();
    const original = jevConfig(store);
    const e1 = store.getState().edges.find((e) => e.id === 'e1')!;
    store.getState().updateNodeConfig('jev1', withOptions(original, ['low']));
    const e2 = store.getState().edges.find((e) => e.id === 'e2')!;
    expect(e2.data?.invalid).toBe(true);
    expect(e2.className).toBe('edge-invalid');
    expect(store.getState().edges.find((e) => e.id === 'e1')).toBe(e1);
    expect(
      store
        .getState()
        .getDefinition()
        .edges.map((e) => e.id),
    ).toContain('e2');
    expect(validateWorkflow(store.getState().getDefinition()).map((i) => i.code)).toContain(
      'edge.port-missing',
    );

    store.getState().updateNodeConfig('jev1', original);
    const restored = store.getState().edges.find((e) => e.id === 'e2')!;
    expect(restored.data?.invalid).toBeUndefined();
    expect(restored.className).toBeUndefined();
  });
});

describe('renameNode', () => {
  it.each([
    ['nope', 'x1', 'not-found'],
    ['jev1', 'Bad Id', 'invalid-id'],
    ['jev1', 'llm1', 'duplicate-id'],
  ])('rejects %s -> %s as %s without changing state', (from, to, reason) => {
    const store = demo();
    const { nodes, edges } = store.getState();
    expect(store.getState().renameNode(from, to)).toEqual({ ok: false, reason });
    expect(store.getState().nodes).toBe(nodes);
    expect(store.getState().edges).toBe(edges);
  });

  it('renaming to the same id is a no-op success', () => {
    const store = demo();
    const { nodes } = store.getState();
    expect(store.getState().renameNode('jev1', 'jev1')).toEqual({ ok: true });
    expect(store.getState().nodes).toBe(nodes);
  });

  it('rewrites edges and references on both sides', () => {
    const store = demo();
    const out = store.getState().nodes.find((n) => n.id === 'out_low')!;
    store.getState().updateNodeConfig('out_high', { value: '{{jev1.urgency.choice}}' });
    expect(store.getState().renameNode('jev1', 'jev2')).toEqual({ ok: true });
    const s = store.getState();
    expect(s.nodes.some((n) => n.id === 'jev2')).toBe(true);
    expect(s.nodes.find((n) => n.id === 'out_high')!.data.config!).toEqual({
      value: '{{jev2.urgency.choice}}',
    });
    expect(s.nodes.find((n) => n.id === 'out_low')).toBe(out);
    expect(s.edges.find((e) => e.id === 'e1')!.target).toBe('jev2');
    expect(s.edges.find((e) => e.id === 'e2')!.source).toBe('jev2');
    expect(s.issues.some((i) => i.code === 'ref.unknown-root')).toBe(false);
  });

  it('renames input1 and updates references to it', () => {
    const store = demo();
    store.getState().renameNode('input1', 'ticket_in');
    expect(store.getState().nodes.find((n) => n.id === 'llm1')!.data.config!.prompt).toContain(
      '{{ticket_in.ticket}}',
    );
    expect(store.getState().issues.some((i) => i.code === 'ref.unknown-root')).toBe(false);
  });
});

describe('removeNodes', () => {
  it('removes attached edges and leaves the rest', () => {
    const store = demo();
    store.getState().removeNodes(['llm1']);
    expect(store.getState().nodes.map((n) => n.id)).not.toContain('llm1');
    expect(
      store
        .getState()
        .edges.map((e) => e.id)
        .sort(),
    ).toEqual(['e1', 'e4']);
  });
});

describe('onConnect', () => {
  it('adds an edge with a generated id and rejects invalid ones', () => {
    const store = demo();
    const conn = { source: 'input1', sourceHandle: 'out', target: 'out_low', targetHandle: 'in' };
    store.getState().onConnect(conn);
    expect(store.getState().edges[store.getState().edges.length - 1]!.id).toBe('e5');
    store.getState().onConnect(conn); // duplicate
    store.getState().onConnect({ ...conn, target: 'input1' }); // self
    store.getState().onConnect({ ...conn, targetHandle: 'nope' }); // bad handle
    expect(store.getState().edges).toHaveLength(5);
  });
});

describe('onNodesChange', () => {
  it('drag frames move the node without dirty or revalidation', () => {
    const store = demo();
    const { issues } = store.getState();
    store
      .getState()
      .onNodesChange([{ type: 'position', id: 'llm1', position: { x: 9, y: 9 }, dragging: true }]);
    expect(store.getState().nodes.find((n) => n.id === 'llm1')!.position).toEqual({ x: 9, y: 9 });
    expect(store.getState().dirty).toBe(false);
    expect(store.getState().issues).toBe(issues);
  });

  it('drag end sets dirty without revalidating, and moving back clears it', () => {
    const store = demo();
    const { issues } = store.getState();
    store
      .getState()
      .onNodesChange([{ type: 'position', id: 'llm1', position: { x: 9, y: 9 }, dragging: false }]);
    expect(store.getState().dirty).toBe(true);
    expect(store.getState().issues).toBe(issues);
    store
      .getState()
      .onNodesChange([
        { type: 'position', id: 'llm1', position: { x: 0, y: 280 }, dragging: false },
      ]);
    expect(store.getState().dirty).toBe(false);
  });

  it('does not call toDefinition on a drag frame', () => {
    const store = demo();
    const spy = vi.spyOn(schema, 'toDefinition');
    store
      .getState()
      .onNodesChange([{ type: 'position', id: 'llm1', position: { x: 9, y: 9 }, dragging: true }]);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('remove revalidates and select does not set dirty', () => {
    const store = demo();
    store.getState().onNodesChange([{ type: 'select', id: 'llm1', selected: true }]);
    expect(store.getState().dirty).toBe(false);
    store.getState().onNodesChange([{ type: 'remove', id: 'llm1' }]);
    expect(store.getState().dirty).toBe(true);
    expect(store.getState().issues.some((i) => i.code === 'ref.unknown-root')).toBe(true);
  });
});

describe('onViewportChange', () => {
  it('stores the viewport without dirty', () => {
    const store = demo();
    store.getState().onViewportChange({ x: 1, y: 2, zoom: 3 });
    expect(store.getState().viewport).toEqual({ x: 1, y: 2, zoom: 3 });
    expect(store.getState().dirty).toBe(false);
  });
});

describe('dirty tracking', () => {
  it('changing a config and back clears dirty', () => {
    const store = demo();
    const original = store.getState().nodes.find((n) => n.id === 'out_low')!.data.config!;
    store.getState().updateNodeConfig('out_low', { value: 'x' });
    expect(store.getState().dirty).toBe(true);
    store.getState().updateNodeConfig('out_low', original);
    expect(store.getState().dirty).toBe(false);
  });

  it('markSaved makes the current state the baseline', () => {
    const store = demo();
    store.getState().updateNodeConfig('out_low', { value: 'x' });
    store.getState().markSaved();
    expect(store.getState().dirty).toBe(false);
    store.getState().updateNodeConfig('out_low', { value: 'y' });
    expect(store.getState().dirty).toBe(true);
  });

  it('an unrepresentable state is dirty and markSaved ignores it', () => {
    const store = demo();
    store.getState().updateMeta({ name: '' });
    expect(store.getState().dirty).toBe(true);
    store.getState().markSaved();
    expect(store.getState().dirty).toBe(true);
  });
});

describe('workflow-level actions', () => {
  it('renaming the workflow sets dirty', () => {
    const store = demo();
    store.getState().updateMeta({ name: 'Other' });
    expect(store.getState().name).toBe('Other');
    expect(store.getState().dirty).toBe(true);
  });

  it('declaring a variable makes a $vars reference valid', () => {
    const store = demo();
    store.getState().updateNodeConfig('out_low', { value: '{{$vars.x}}' });
    const hasIssue = () => store.getState().issues.some((i) => i.nodeId === 'out_low');
    expect(hasIssue()).toBe(true);
    store.getState().setVariables([{ name: 'x', type: 'string' }]);
    expect(hasIssue()).toBe(false);
  });

  it('updateSettings merges, updateNodeMeta and updateEdgeLabel edit and clear keys', () => {
    const store = demo();
    store.getState().updateSettings({ maxIterations: 5 });
    expect(store.getState().settings.maxIterations).toBe(5);
    store.getState().updateNodeMeta('jev1', { label: undefined, join: 'all' });
    const node = store.getState().nodes.find((n) => n.id === 'jev1')!;
    expect('label' in node.data).toBe(false);
    expect(node.data.join).toBe('all');
    store.getState().updateEdgeLabel('e2', undefined);
    expect('label' in store.getState().edges.find((e) => e.id === 'e2')!).toBe(false);
    store.getState().updateEdgeLabel('e2', 'hi');
    expect(store.getState().edges.find((e) => e.id === 'e2')!.label).toBe('hi');
    store.getState().removeEdges(['e2']);
    expect(store.getState().edges.map((e) => e.id)).not.toContain('e2');
  });
});

describe('loadWorkflow / getDefinition / reset', () => {
  it('round-trips a definition', () => {
    const store = createWorkflowStore();
    store.getState().loadWorkflow(fromDefinition(doc()));
    expect(store.getState().getDefinition()).toEqual(doc());
    expect(store.getState().dirty).toBe(false);
  });

  it('deselects and clears leftover optional fields', () => {
    const store = demo();
    store.getState().updateMeta({ description: 'd' });
    store.getState().onViewportChange({ x: 1, y: 1, zoom: 1 });
    store.getState().selectNodes(['llm1']);
    store.getState().loadWorkflow(fromDefinition(doc()));
    const s = store.getState();
    expect(s.description).toBeUndefined();
    expect(s.viewport).toBeUndefined();
    expect(s.nodes.some((n) => n.selected)).toBe(false);
  });

  it('getDefinition throws for an unrepresentable state without changing the store', () => {
    const store = demo();
    store.getState().updateMeta({ name: '' });
    const before = store.getState();
    expect(() => store.getState().getDefinition()).toThrow();
    expect(store.getState().nodes).toBe(before.nodes);
  });

  it('reset returns to a blank clean workflow', () => {
    const store = demo();
    store.getState().reset();
    expect(store.getState().nodes).toEqual([]);
    expect(store.getState().dirty).toBe(false);
  });
});

describe('selection', () => {
  const edgeId = () => demo().getState().edges[0]!.id;

  it('selectEdges selects exactly those edges, deselects nodes, and is not a document change', () => {
    const store = demo();
    const id = store.getState().edges[0]!.id;
    store.getState().selectNodes(['llm1']);
    const issues = store.getState().issues;
    store.getState().selectEdges([id]);
    const s = store.getState();
    expect(s.edges.filter((e) => e.selected).map((e) => e.id)).toEqual([id]);
    expect(s.nodes.some((n) => n.selected)).toBe(false);
    expect(s.dirty).toBe(false);
    expect(s.issues).toBe(issues);
  });

  it('selectNodes deselects edges', () => {
    const store = demo();
    store.getState().selectEdges([edgeId()]);
    store.getState().selectNodes(['llm1']);
    expect(store.getState().edges.some((e) => e.selected)).toBe(false);
    expect(
      store
        .getState()
        .nodes.filter((n) => n.selected)
        .map((n) => n.id),
    ).toEqual(['llm1']);
  });
});

describe('insertFragment', () => {
  const llm = (prompt: string) => ({
    label: undefined,
    join: 'any' as const,
    config: { provider: 'anthropic', model: 'm', prompt },
  });
  const chain = () => ({
    nodes: [
      { id: 'a', type: 'llm', position: { x: 0, y: 0 }, data: llm('hi') },
      { id: 'b', type: 'llm', position: { x: 100, y: 0 }, data: llm('{{a.text}}') },
      {
        id: 'c',
        type: 'llm',
        position: { x: 200, y: 0 },
        data: llm('{{b.text}} {{a.text}} {{ext.text}}'),
      },
    ],
    edges: [
      { source: 'a', target: 'b' },
      { source: 'b', target: 'c', label: 'x' },
      { source: 'c', target: 'outside' },
    ],
  });

  it('assigns fresh unique ids, offsets positions and selects only the new nodes', () => {
    const store = demo();
    store.getState().selectAllNodes();
    const before = store.getState().nodes.map((n) => n.id);
    const ids = store.getState().insertFragment(chain(), { x: 10, y: 20 });
    expect(ids).toEqual(['llm2', 'llm3', 'llm4']);
    expect(new Set([...before, ...ids]).size).toBe(before.length + 3);
    const s = store.getState();
    expect(s.nodes.filter((n) => n.selected).map((n) => n.id)).toEqual(ids);
    expect(s.nodes.find((n) => n.id === 'llm3')!.position).toEqual({ x: 110, y: 20 });
  });

  it('remaps internal references simultaneously and keeps external ones', () => {
    const store = createWorkflowStore();
    store.getState().addNode('llm', { x: 0, y: 0 }); // occupies llm1
    const ids = store.getState().insertFragment(chain(), { x: 0, y: 0 });
    expect(ids).toEqual(['llm2', 'llm3', 'llm4']);
    const prompt = (id: string) =>
      store.getState().nodes.find((n) => n.id === id)!.data.config!.prompt;
    expect(prompt('llm3')).toBe('{{llm2.text}}');
    expect(prompt('llm4')).toBe('{{llm3.text}} {{llm2.text}} {{ext.text}}');
  });

  it('copies only internal edges, with labels', () => {
    const store = createWorkflowStore();
    store.getState().insertFragment(chain(), { x: 0, y: 0 });
    const edges = store.getState().edges;
    expect(edges.map((e) => [e.source, e.target, e.label])).toEqual([
      ['llm1', 'llm2', undefined],
      ['llm2', 'llm3', 'x'],
    ]);
    expect(new Set(edges.map((e) => e.id)).size).toBe(2);
  });

  it('commits once and does not share config with the source', () => {
    const store = createWorkflowStore();
    const fragment = chain();
    let notifications = 0;
    store.subscribe(() => notifications++);
    store.getState().insertFragment(fragment, { x: 0, y: 0 });
    expect(notifications).toBe(1);
    expect(store.getState().nodes[0]!.data.config!).not.toBe(fragment.nodes[0]!.data.config);
    expect(store.getState().dirty).toBe(true);
  });

  it('skips unknown types and the edges touching them', () => {
    const store = createWorkflowStore();
    const fragment = chain();
    fragment.nodes[1]!.type = 'mystery';
    const ids = store.getState().insertFragment(fragment, { x: 0, y: 0 });
    expect(ids).toEqual(['llm1', 'llm2']);
    expect(store.getState().edges).toEqual([]);
  });

  it('does nothing for an empty fragment', () => {
    const store = createWorkflowStore();
    expect(store.getState().insertFragment({ nodes: [], edges: [] }, { x: 0, y: 0 })).toEqual([]);
    expect(store.getState().dirty).toBe(false);
  });
});

describe('selection helpers', () => {
  it('selectAllNodes selects every node', () => {
    const store = demo();
    store.getState().selectAllNodes();
    expect(store.getState().nodes.every((n) => n.selected)).toBe(true);
  });

  it('selectSelectedFragment returns selected nodes and edges between them', () => {
    const store = demo();
    expect(selectSelectedFragment(store.getState())).toEqual({ nodes: [], edges: [] });
    store.getState().selectAllNodes();
    const all = selectSelectedFragment(store.getState());
    expect(all.nodes).toHaveLength(store.getState().nodes.length);
    expect(all.edges).toHaveLength(store.getState().edges.length);
    const first = store.getState().nodes[0]!.id;
    store.getState().selectNodes([first]);
    expect(selectSelectedFragment(store.getState()).edges).toEqual([]);
  });
});

describe('undo and redo', () => {
  const tick = () => new Promise<void>((r) => queueMicrotask(r));
  const pos = (store: ReturnType<typeof demo>, id: string) =>
    store.getState().nodes.find((n) => n.id === id)!.position;

  it('undoes and redoes addNode with the same id', async () => {
    const store = demo();
    const id = store.getState().addNode('llm', { x: 1, y: 2 })!;
    const node = store.getState().nodes.find((n) => n.id === id);
    expect(store.getState().canUndo).toBe(true);
    store.getState().undo();
    expect(store.getState().nodes.some((n) => n.id === id)).toBe(false);
    expect(store.getState().canRedo).toBe(true);
    store.getState().redo();
    expect(store.getState().nodes.find((n) => n.id === id)).toBe(node);
  });

  it('restores nodes and edges together after removeNodes', () => {
    const store = demo();
    const { nodes, edges } = store.getState();
    store.getState().removeNodes(['llm1']);
    store.getState().undo();
    expect(store.getState().nodes).toEqual(nodes);
    expect(store.getState().edges).toEqual(edges);
  });

  it('groups same-tick node and edge removal into one step', async () => {
    const store = demo();
    const before = store.getState().nodes.length;
    store.getState().onNodesChange([{ type: 'remove', id: 'llm1' }]);
    store.getState().onEdgesChange([{ type: 'remove', id: 'e2' }]);
    store.getState().undo();
    expect(store.getState().nodes).toHaveLength(before);
    expect(store.getState().canUndo).toBe(false);
  });

  it('records a drag as one step and restores the pre-drag position', async () => {
    const store = demo();
    const start = { ...pos(store, 'llm1') };
    const drag = (x: number, dragging: boolean) =>
      store
        .getState()
        .onNodesChange([{ type: 'position', id: 'llm1', position: { x, y: start.y }, dragging }]);
    drag(start.x + 5, true);
    drag(start.x + 10, true);
    expect(store.getState().canUndo).toBe(false);
    drag(start.x + 10, false);
    await tick();
    expect(store.getState().canUndo).toBe(true);
    store.getState().undo();
    expect(pos(store, 'llm1')).toEqual(start);
    expect(store.getState().canUndo).toBe(false);
  });

  it('adds no step for a drag that ends where it started, and one step for a multi-node drag', async () => {
    const store = demo();
    const p = pos(store, 'llm1');
    store
      .getState()
      .onNodesChange([
        { type: 'position', id: 'llm1', position: { x: p.x + 3, y: p.y }, dragging: true },
      ]);
    store
      .getState()
      .onNodesChange([{ type: 'position', id: 'llm1', position: p, dragging: false }]);
    expect(store.getState().canUndo).toBe(false);

    const a = pos(store, 'llm1');
    const b = pos(store, 'out_low');
    const move = (dx: number, dragging: boolean) =>
      store.getState().onNodesChange([
        { type: 'position', id: 'llm1', position: { x: a.x + dx, y: a.y }, dragging },
        { type: 'position', id: 'out_low', position: { x: b.x + dx, y: b.y }, dragging },
      ]);
    move(4, true);
    move(8, false);
    store.getState().undo();
    expect(pos(store, 'llm1')).toEqual(a);
    expect(pos(store, 'out_low')).toEqual(b);
    expect(store.getState().canUndo).toBe(false);
  });

  it('coalesces typing on one node within the window', async () => {
    vi.useFakeTimers();
    try {
      const store = demo();
      const cfg = () => store.getState().nodes.find((n) => n.id === 'llm1')!.data.config!;
      const original = cfg();
      for (let i = 0; i < 10; i++) {
        store.getState().updateNodeConfig('llm1', { ...original, prompt: `p${i}` });
        await Promise.resolve();
      }
      store.getState().undo();
      expect(cfg()).toBe(original);
      expect(store.getState().canUndo).toBe(false);

      store.getState().redo();
      store.getState().updateNodeConfig('llm1', { ...original, prompt: 'a' });
      await Promise.resolve();
      vi.advanceTimersByTime(900);
      store.getState().updateNodeConfig('llm1', { ...original, prompt: 'b' });
      store.getState().undo();
      expect(cfg().prompt).toBe('a');
    } finally {
      vi.useRealTimers();
    }
  });

  it('starts a new step for another node or after endCoalescing', async () => {
    const store = demo();
    const c = (id: string) => store.getState().nodes.find((n) => n.id === id)!.data.config!;
    const originalState = c('jev1').state;
    store.getState().updateNodeConfig('llm1', { ...c('llm1'), prompt: 'a' });
    await tick();
    store.getState().updateNodeConfig('jev1', { ...c('jev1'), state: 'x' });
    await tick();
    store.getState().updateNodeConfig('jev1', { ...c('jev1'), state: 'xy' });
    await tick();
    store.getState().endCoalescing();
    store.getState().updateNodeConfig('jev1', { ...c('jev1'), state: 'xyz' });
    store.getState().undo();
    expect(c('jev1').state).toBe('xy');
    store.getState().undo();
    expect(c('jev1').state).toBe(originalState);
    store.getState().undo();
    expect(store.getState().canUndo).toBe(false);
  });

  it('undoes a rename with ids, endpoints and references together', () => {
    const store = demo();
    const before = { nodes: store.getState().nodes, edges: store.getState().edges };
    expect(store.getState().renameNode('llm1', 'writer').ok).toBe(true);
    store.getState().undo();
    expect(store.getState().nodes).toEqual(before.nodes);
    expect(store.getState().edges).toEqual(before.edges);
  });

  it('restores issues and dangling-edge flags', () => {
    const store = demo();
    const original = jevConfig(store);
    const issuesBefore = store.getState().issues;
    store.getState().updateNodeConfig('jev1', withOptions(original, ['other']));
    expect(store.getState().edges.some((e) => e.data?.invalid)).toBe(true);
    store.getState().undo();
    expect(store.getState().edges.some((e) => e.data?.invalid)).toBe(false);
    expect(store.getState().issues).toEqual(issuesBefore);
  });

  it('tracks dirty across undo and save', async () => {
    const store = demo();
    store.getState().updateMeta({ name: 'Changed' });
    expect(store.getState().dirty).toBe(true);
    store.getState().undo();
    expect(store.getState().dirty).toBe(false);
    store.getState().redo();
    store.getState().markSaved();
    expect(store.getState().canUndo).toBe(true);
    store.getState().undo();
    expect(store.getState().dirty).toBe(true);
  });

  it('clears history on loadWorkflow and reset', () => {
    const store = demo();
    store.getState().updateMeta({ name: 'x' });
    store.getState().reset();
    expect(store.getState().canUndo).toBe(false);
    store.getState().updateMeta({ name: 'y' });
    store.getState().loadWorkflow(fromDefinition(doc()));
    expect(store.getState().canUndo).toBe(false);
    expect(store.getState().canRedo).toBe(false);
  });

  it('adds no step for selection, viewport or dimensions changes', () => {
    const store = demo();
    store.getState().selectNodes(['llm1']);
    store.getState().selectAllNodes();
    store.getState().clearSelection();
    store.getState().onViewportChange({ x: 1, y: 2, zoom: 1 });
    store
      .getState()
      .onNodesChange([{ type: 'dimensions', id: 'llm1', dimensions: { width: 10, height: 10 } }]);
    store.getState().onNodesChange([{ type: 'select', id: 'llm1', selected: true }]);
    expect(store.getState().canUndo).toBe(false);
  });

  it('clears redo on a new edit', async () => {
    const store = demo();
    store.getState().updateMeta({ name: 'a' });
    store.getState().undo();
    expect(store.getState().canRedo).toBe(true);
    store.getState().updateSettings({});
    expect(store.getState().canRedo).toBe(false);
  });

  it('keeps only 100 steps', async () => {
    const store = demo();
    for (let i = 0; i < 101; i++) {
      store.getState().updateSettings({ maxSteps: i + 1 } as never);
      await tick();
    }
    let n = 0;
    while (store.getState().canUndo) {
      store.getState().undo();
      n++;
    }
    expect(n).toBe(100);
  });

  it('is a no-op on an empty stack', () => {
    const store = demo();
    const before = store.getState();
    expect(store.getState().undo()).toEqual([]);
    expect(store.getState().redo()).toEqual([]);
    expect(store.getState()).toBe(before);
  });

  it('returns the ids of changed nodes', () => {
    const store = demo();
    const id = store.getState().addNode('llm', { x: 0, y: 0 })!;
    expect(store.getState().undo()).toEqual([id]);
    expect(store.getState().redo()).toEqual([id]);
  });
});

describe('applyLayout', () => {
  it('moves only the given nodes as one undo step', () => {
    const store = demo();
    const before = store.getState().nodes.map((n) => n.position);
    const [a, b] = store.getState().nodes;
    store.getState().applyLayout({ [a!.id]: { x: 1001, y: 2 }, [b!.id]: { x: 3, y: 1002 } });
    const s = store.getState();
    expect(s.nodes[0]!.position).toEqual({ x: 1001, y: 2 });
    expect(s.nodes[2]!.position).toEqual(before[2]);
    expect(s.dirty).toBe(true);
    s.undo();
    expect(store.getState().nodes.map((n) => n.position)).toEqual(before);
    expect(store.getState().canUndo).toBe(false);
  });

  it('is a no-op when nothing moves', () => {
    const store = demo();
    const positions = Object.fromEntries(store.getState().nodes.map((n) => [n.id, n.position]));
    store.getState().applyLayout(positions);
    expect(store.getState().canUndo).toBe(false);
    expect(store.getState().dirty).toBe(false);
  });
});

describe('variables', () => {
  const withVars = () => {
    const store = demo();
    store.getState().setVariables([
      { name: 'tone', type: 'string', default: 'kind' },
      { name: 'limit', type: 'number', default: 5 },
    ]);
    const llm = store.getState().nodes.find((n) => n.type === 'llm')!;
    store.getState().updateNodeConfig(llm.id, {
      ...llm.data.config!,
      prompt: 'Be {{$vars.tone}} ({{$vars.limit}})',
    });
    store.getState().endCoalescing();
    return { store, llmId: llm.id };
  };
  const prompt = (store: ReturnType<typeof demo>, id: string) =>
    store.getState().nodes.find((n) => n.id === id)!.data.config!.prompt;

  it('renameVariable rewrites the declaration and references in one undo step', async () => {
    const { store, llmId } = withVars();
    await new Promise<void>((r) => queueMicrotask(r));
    const untouched = store.getState().nodes.find((n) => n.id === 'jev1');
    expect(store.getState().renameVariable('tone', 'mood')).toEqual({ ok: true });
    expect(store.getState().variables.map((v) => v.name)).toEqual(['mood', 'limit']);
    expect(prompt(store, llmId)).toBe('Be {{$vars.mood}} ({{$vars.limit}})');
    expect(store.getState().nodes.find((n) => n.id === 'jev1')).toBe(untouched);
    expect(store.getState().issues.filter((i) => i.code === 'ref.unknown-variable')).toEqual([]);
    store.getState().undo();
    expect(store.getState().variables.map((v) => v.name)).toEqual(['tone', 'limit']);
    expect(prompt(store, llmId)).toBe('Be {{$vars.tone}} ({{$vars.limit}})');
  });

  it.each([
    ['ghost', 'x', 'not-found'],
    ['tone', 'Bad Name', 'invalid-name'],
    ['tone', 'limit', 'duplicate-name'],
  ])('renameVariable(%s, %s) fails with %s and changes nothing', (from, to, reason) => {
    const { store } = withVars();
    const before = store.getState().variables;
    expect(store.getState().renameVariable(from, to)).toEqual({ ok: false, reason });
    expect(store.getState().variables).toBe(before);
  });

  it('renameVariable to the same name is a no-op success', () => {
    const { store } = withVars();
    const before = store.getState().variables;
    expect(store.getState().renameVariable('tone', 'tone')).toEqual({ ok: true });
    expect(store.getState().variables).toBe(before);
  });

  it('updateVariable keeps a default that fits the new type, converts it, or drops it', () => {
    const { store } = withVars();
    const get = (n: string) => store.getState().variables.find((v) => v.name === n)!;
    store.getState().updateVariable('limit', { type: 'string' });
    expect(get('limit')).toEqual({ name: 'limit', type: 'string', default: '5' });
    store.getState().updateVariable('limit', { type: 'number' });
    expect(get('limit')).toEqual({ name: 'limit', type: 'number', default: 5 });
    store.getState().updateVariable('tone', { type: 'number' });
    expect(get('tone')).toEqual({ name: 'tone', type: 'number' });
    store.getState().updateVariable('limit', { default: undefined });
    expect(get('limit')).toEqual({ name: 'limit', type: 'number' });
    store.getState().updateVariable('limit', { default: 9 });
    expect(get('limit').default).toBe(9);
  });

  it('addVariable picks the first free name, and is undoable', () => {
    const store = demo();
    expect(store.getState().addVariable()).toBe('var1');
    store.getState().endCoalescing();
    store.getState().setVariables([
      { name: 'var1', type: 'string' },
      { name: 'var3', type: 'string' },
    ]);
    expect(store.getState().addVariable()).toBe('var2');
    expect(store.getState().variables).toHaveLength(3);
  });

  it('removeVariable leaves references behind as problems', async () => {
    const { store } = withVars();
    await new Promise<void>((r) => queueMicrotask(r));
    store.getState().removeVariable('tone');
    expect(store.getState().variables.map((v) => v.name)).toEqual(['limit']);
    expect(store.getState().issues.some((i) => i.code === 'ref.unknown-variable')).toBe(true);
    store.getState().undo();
    expect(store.getState().variables).toHaveLength(2);
  });

  it('selectVariableUsage lists each field once, memoised on nodes', () => {
    const { store, llmId } = withVars();
    const usage = selectVariableUsage(store.getState());
    expect(usage.get('tone')).toEqual([{ nodeId: llmId, path: 'prompt' }]);
    expect(usage.get('limit')).toEqual([{ nodeId: llmId, path: 'prompt' }]);
    expect(selectVariableUsage(store.getState())).toBe(usage);
  });
});

describe('unrepresentable and unknown targets', () => {
  const unrepresentable = () => ({ ...fromDefinition(doc()), name: '' });

  it('starts dirty and reports the problem when the initial document cannot be saved', () => {
    const store = createWorkflowStore(unrepresentable());
    expect(store.getState().issues.some((i) => i.code === 'document.unrepresentable')).toBe(true);
    store.getState().updateMeta({ name: 'Fixed' });
    expect(store.getState().dirty).toBe(true);
  });

  it('loading an unrepresentable workflow leaves no saved baseline', () => {
    const store = demo();
    store.getState().loadWorkflow(unrepresentable());
    expect(store.getState().dirty).toBe(true);
    store.getState().updateMeta({ name: 'Fixed' });
    expect(store.getState().dirty).toBe(true);
  });

  it('ignores edits to a node that does not exist', () => {
    const store = demo();
    const before = store.getState();
    store.getState().updateNodeConfig('nope', {});
    store.getState().updateNodeMeta('nope', { label: 'x' });
    expect(store.getState().nodes).toBe(before.nodes);
    expect(store.getState().canUndo).toBe(false);
  });

  it('does not record history for a change that touches nothing', () => {
    const store = demo();
    store.getState().setVariables(store.getState().variables);
    expect(store.getState().canUndo).toBe(false);
  });

  it('ignores unknown variables in update and remove', () => {
    const store = demo();
    store.getState().setVariables([{ name: 'x', type: 'string' }]);
    const variables = store.getState().variables;
    store.getState().updateVariable('nope', { type: 'number' });
    store.getState().removeVariable('nope');
    expect(store.getState().variables).toBe(variables);
  });
});

describe('onNodesChange and onEdgesChange details', () => {
  it('a drag end alongside other changes only reassigns the node that was dragged', () => {
    const store = demo();
    store.getState().onNodesChange([
      { type: 'select', id: 'jev1', selected: true },
      { type: 'position', id: 'llm1', position: { x: 9, y: 9 }, dragging: false },
    ]);
    expect(store.getState().nodes.find((n) => n.id === 'llm1')!.position).toEqual({ x: 9, y: 9 });
  });

  it('an edge replace is a structural change', () => {
    const store = demo();
    const edge = store.getState().edges[0]!;
    store
      .getState()
      .onEdgesChange([{ type: 'replace', id: edge.id, item: { ...edge, label: 'x' } }]);
    expect(store.getState().dirty).toBe(true);
    expect(store.getState().edges[0]!.label).toBe('x');
  });
});
