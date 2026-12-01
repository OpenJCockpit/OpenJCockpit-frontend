// @vitest-environment node
import type { Edge } from '@xyflow/react';

import { isAnnotationNode, type AppNode, type WorkflowFlowNode } from './appNode';
import fixture from './fixtures/triage.workflow.json';
import { fromDefinition, toDefinition, type EditorState } from './mapping';
import { WorkflowSchema, type Workflow } from './workflow';

/** A canonical document: joins filled in, positions for every node, ports omitted when default. */
function canonical(): Workflow {
  const doc = WorkflowSchema.parse(structuredClone(fixture));
  return {
    ...doc,
    ui: {
      viewport: { x: 5, y: 6, zoom: 0.5 },
      positions: Object.fromEntries(doc.nodes.map((n, i) => [n.id, { x: i * 10, y: i * 20 }])),
    },
  };
}

const node = (id: string, type: string, extra: Partial<WorkflowFlowNode> = {}): AppNode => ({
  id,
  type,
  position: { x: 1, y: 2 },
  data: { config: {}, join: 'any' },
  ...extra,
});

function state(nodes: AppNode[], edges: Edge[]): EditorState {
  return { id: 'wf', name: 'n', settings: {}, variables: [], nodes, edges };
}

describe('fromDefinition', () => {
  it('maps nodes, positions, handles and viewport', () => {
    const s = fromDefinition(canonical());
    expect(s.nodes.map((n) => n.id)).toEqual(['input1', 'jev1', 'llm1', 'out_high', 'out_low']);
    expect(s.nodes[1]).toMatchObject({
      type: 'jev',
      position: { x: 10, y: 20 },
      data: { label: 'Classify', join: 'any' },
    });
    expect(s.edges[0]).toMatchObject({
      source: 'input1',
      sourceHandle: 'out',
      target: 'jev1',
      targetHandle: 'in',
    });
    expect(s.edges[1]).toMatchObject({ sourceHandle: 'urgency.high', label: 'high' });
    expect(s.viewport).toEqual({ x: 5, y: 6, zoom: 0.5 });
  });

  it('defaults a missing position to the origin and omits absent label and viewport', () => {
    const noUi = structuredClone(fixture) as Record<string, unknown>;
    delete noUi.ui;
    const doc = WorkflowSchema.parse(noUi);
    const s = fromDefinition(doc);
    expect(s.nodes[0]!.position).toEqual({ x: 0, y: 0 });
    expect('label' in s.nodes[0]!.data).toBe(false);
    expect(s.viewport).toBeUndefined();
  });
});

describe('toDefinition', () => {
  it('omits default ports and restores them on the way back', () => {
    const def = toDefinition(fromDefinition(canonical()));
    expect(def.edges[0]).toEqual({
      id: 'e1',
      source: { node: 'input1' },
      target: { node: 'jev1' },
    });
    expect(def.edges[1]!.source).toEqual({ node: 'jev1', port: 'urgency.high' });
    expect(fromDefinition(def).edges[0]).toMatchObject({ sourceHandle: 'out', targetHandle: 'in' });
  });

  it('treats null and undefined handles as the default port', () => {
    const def = toDefinition(
      state(
        [node('a', 'input'), node('b', 'output')],
        [{ id: 'e1', source: 'a', target: 'b', sourceHandle: null, targetHandle: undefined }],
      ),
    );
    expect(def.edges[0]).toEqual({ id: 'e1', source: { node: 'a' }, target: { node: 'b' } });
  });

  it('does not leak React Flow runtime fields', () => {
    const noisy = node('a', 'input', {
      selected: true,
      dragging: true,
      measured: { width: 10, height: 10 },
      width: 10,
      height: 10,
      style: { color: 'red' },
    });
    const def = toDefinition(
      state(
        [noisy, node('b', 'output')],
        [{ id: 'e1', source: 'a', target: 'b', animated: true, selected: true, style: {} }],
      ),
    );
    expect(Object.keys(def.nodes[0]!).sort()).toEqual(['config', 'id', 'join', 'type']);
    expect(Object.keys(def.edges[0]!).sort()).toEqual(['id', 'source', 'target']);
  });

  it('records positions for every node and the viewport', () => {
    const def = toDefinition({
      ...state([node('a', 'input'), node('b', 'output')], []),
      viewport: { x: 1, y: 2, zoom: 3 },
    });
    expect(def.ui).toEqual({
      viewport: { x: 1, y: 2, zoom: 3 },
      positions: { a: { x: 1, y: 2 }, b: { x: 1, y: 2 } },
    });
    expect(def.schemaVersion).toBe(2);
  });

  it('throws a descriptive error on an edge with no source', () => {
    const bad = state([node('a', 'input')], [{ id: 'e1', target: 'a' } as unknown as Edge]);
    expect(() => toDefinition(bad)).toThrow(/e1.*no source/);
    const bad2 = state([node('a', 'input')], [{ id: 'e2', source: 'a' } as unknown as Edge]);
    expect(() => toDefinition(bad2)).toThrow(/e2.*no target/);
  });

  it('throws when the state cannot be represented (bad node id)', () => {
    expect(() => toDefinition(state([node('Bad Id', 'input')], []))).toThrow(
      /cannot be represented/,
    );
  });

  it('has deterministic key order', () => {
    const s = fromDefinition(canonical());
    const a = JSON.stringify(toDefinition(s));
    const b = JSON.stringify(toDefinition(structuredClone(s)));
    expect(a).toBe(b);
    expect(Object.keys(JSON.parse(a))).toEqual([
      'schemaVersion',
      'id',
      'name',
      'settings',
      'variables',
      'nodes',
      'edges',
      'annotations',
      'ui',
    ]);
    expect(Object.keys(JSON.parse(a).nodes[1])).toEqual(['id', 'type', 'label', 'join', 'config']);
  });

  it('keeps the description when present', () => {
    const doc = { ...canonical(), description: 'hello' };
    expect(toDefinition(fromDefinition(doc))).toEqual(doc);
    expect(Object.keys(toDefinition(fromDefinition(doc)))[3]).toBe('description');
  });
});

describe('round trips', () => {
  it('toDefinition(fromDefinition(doc)) deep-equals a canonical doc', () => {
    const doc = canonical();
    expect(toDefinition(fromDefinition(doc))).toEqual(doc);
  });

  it('fromDefinition(toDefinition(state)) reproduces ids, types, data, positions and handles', () => {
    const s = fromDefinition(canonical());
    const again = fromDefinition(toDefinition(s));
    expect(again.nodes).toEqual(s.nodes);
    expect(again.edges).toEqual(s.edges);
    expect(again.viewport).toEqual(s.viewport);
  });

  it('unknown node types survive with config untouched, in both directions', () => {
    const doc = canonical();
    const config = { anything: [1, { deep: true }], nested: { x: null } };
    doc.nodes.push({ id: 'mystery', type: 'mystery', join: 'all', config });
    doc.ui!.positions!.mystery = { x: 9, y: 9 };
    const s = fromDefinition(doc);
    expect(s.nodes[s.nodes.length - 1]!.data).toEqual({ config, join: 'all' });
    expect(toDefinition(s)).toEqual(doc);
  });
});

describe('annotations', () => {
  /** Groups first, which is the canonical order a save produces. */
  function withAnnotations(): Workflow {
    const doc = canonical(); // input1 (0,0), jev1 (10,20), llm1 (20,40), out_high (30,60), out_low (40,80)
    doc.annotations = [
      {
        id: 'group1',
        kind: 'group',
        title: 'Triage',
        color: 'green',
        members: ['jev1', 'llm1', 'note1'],
      },
      { id: 'note1', kind: 'note', text: 'Retries live in the caller.', color: 'pink' },
    ];
    doc.ui!.positions!.group1 = { x: 5, y: 10 };
    doc.ui!.positions!.note1 = { x: 100, y: 200 };
    doc.ui!.sizes = { group1: { w: 480, h: 300 }, note1: { w: 210, h: 130 } };
    return doc;
  }

  it('never appear in nodes, in either direction', () => {
    const s = fromDefinition(withAnnotations());
    expect(toDefinition(s).nodes.map((n) => n.id)).toEqual([
      'input1',
      'jev1',
      'llm1',
      'out_high',
      'out_low',
    ]);
    expect(s.nodes.filter(isAnnotationNode).map((n) => n.id)).toEqual(['group1', 'note1']);
  });

  it('round-trips a canonical document', () => {
    const doc = withAnnotations();
    expect(toDefinition(fromDefinition(doc))).toEqual(doc);
  });

  it('converts member positions to relative on load and back to absolute on save', () => {
    const s = fromDefinition(withAnnotations());
    const byId = new Map(s.nodes.map((n) => [n.id, n]));
    expect(byId.get('group1')).toMatchObject({
      type: 'group',
      position: { x: 5, y: 10 },
      width: 480,
      height: 300,
    });
    expect(byId.get('jev1')).toMatchObject({ parentId: 'group1', position: { x: 5, y: 10 } }); // (10,20) - (5,10)
    expect(byId.get('llm1')).toMatchObject({ parentId: 'group1', position: { x: 15, y: 30 } });
    expect(byId.get('note1')).toMatchObject({
      type: 'note',
      parentId: 'group1',
      position: { x: 95, y: 190 },
      width: 210,
      height: 130,
    });
    expect(byId.get('input1')!.parentId).toBeUndefined();
    expect(toDefinition(s).ui!.positions).toEqual(withAnnotations().ui!.positions);
  });

  it('puts groups before their children', () => {
    const s = fromDefinition(withAnnotations());
    expect(s.nodes[0]!.id).toBe('group1');
    const index = new Map(s.nodes.map((n, i) => [n.id, i]));
    for (const n of s.nodes) {
      if (n.parentId) expect(index.get(n.parentId)!).toBeLessThan(index.get(n.id)!);
    }
  });

  it('derives members from parentId on save, in state order', () => {
    const s = fromDefinition(withAnnotations());
    s.nodes = s.nodes.map((n) =>
      n.id === 'out_high' ? { ...n, parentId: 'group1', position: { x: 1, y: 1 } } : n,
    );
    const group = toDefinition(s).annotations[0];
    expect(group).toMatchObject({ kind: 'group', members: ['jev1', 'llm1', 'out_high', 'note1'] });
    expect(toDefinition(s).ui!.positions!.out_high).toEqual({ x: 6, y: 11 });
  });

  it('drops unknown, nested and repeated members on load; the first group wins', () => {
    const doc = withAnnotations();
    doc.annotations = [
      {
        id: 'group1',
        kind: 'group',
        title: 'A',
        color: 'blue',
        members: ['jev1', 'ghost', 'group2'],
      },
      { id: 'group2', kind: 'group', title: 'B', color: 'blue', members: ['jev1', 'llm1'] },
    ];
    const byId = new Map(fromDefinition(doc).nodes.map((n) => [n.id, n]));
    expect(byId.get('jev1')!.parentId).toBe('group1');
    expect(byId.get('llm1')!.parentId).toBe('group2');
    expect(byId.get('group2')!.parentId).toBeUndefined();
  });

  it('uses default sizes when none are stored and writes sizes only for annotations', () => {
    const doc = withAnnotations();
    delete doc.ui!.sizes;
    const s = fromDefinition(doc);
    expect(s.nodes.find((n) => n.id === 'note1')).toMatchObject({ width: 200, height: 120 });
    expect(s.nodes.find((n) => n.id === 'group1')).toMatchObject({ width: 480, height: 300 });
    expect(Object.keys(toDefinition(s).ui!.sizes!).sort()).toEqual(['group1', 'note1']);
    expect(toDefinition(fromDefinition(canonical())).ui!.sizes).toBeUndefined();
  });

  it('ignores a parent that is not a group', () => {
    const s = state(
      [
        node('a', 'input', { parentId: 'b', position: { x: 5, y: 5 } }),
        node('b', 'output', { position: { x: 50, y: 50 } }),
      ],
      [],
    );
    expect(toDefinition(s).ui!.positions!.a).toEqual({ x: 5, y: 5 });
  });
});

describe('toDefinition edge cases', () => {
  it('names a node without a type "default"', () => {
    const untyped = {
      id: 'x',
      position: { x: 0, y: 0 },
      data: { config: {}, join: 'any' },
    } as AppNode;
    expect(toDefinition(state([untyped], [])).nodes[0]!.type).toBe('default');
  });

  it('sizes annotations from explicit size, then measured size, then the default', () => {
    const note = (
      id: string,
      extra: Partial<Pick<AppNode, 'width' | 'height' | 'measured' | 'parentId'>>,
    ): AppNode => ({
      id,
      type: 'note',
      position: { x: 0, y: 0 },
      data: { annotation: { id, kind: 'note', text: 't', color: 'yellow' } },
      ...extra,
    });
    const sizes = toDefinition(
      state(
        [
          note('explicit', { width: 300, height: 150 }),
          note('measured', { measured: { width: 210, height: 130 } }),
          note('fallback', {}),
        ],
        [],
      ),
    ).ui!.sizes!;
    expect(sizes.explicit).toEqual({ w: 300, h: 150 });
    expect(sizes.measured).toEqual({ w: 210, h: 130 });
    expect(sizes.fallback).toEqual({ w: 200, h: 120 });
  });

  it('rethrows errors that are not schema violations', () => {
    const s = state([], []);
    s.variables = [
      {
        get name(): string {
          throw new Error('boom');
        },
      },
    ] as unknown as EditorState['variables'];
    expect(() => toDefinition(s)).toThrow('boom');
  });
});
