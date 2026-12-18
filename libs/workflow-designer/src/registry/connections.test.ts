// @vitest-environment node
import { z } from 'zod';
import type { Edge } from '@xyflow/react';

import {
  builtInNodeTypes,
  fromDefinition,
  WorkflowSchema,
} from '@openjcockpit/workflow-designer-core';
import { defineNodeType } from '@openjcockpit/workflow-designer-core';
import { fixtureDefinition } from '@openjcockpit/workflow-designer-core/testing';
const triage = fixtureDefinition();
import type { AppNode } from '@openjcockpit/workflow-designer-core';
import {
  connectionCandidates,
  explainConnection,
  findDanglingEdges,
  isValidConnection,
  portsOf,
} from './connections';

const fixture = () => structuredClone(fromDefinition(WorkflowSchema.parse(triage)));

describe('findDanglingEdges', () => {
  it('finds none in the fixture', () => {
    const { nodes, edges } = fixture();
    expect(findDanglingEdges(nodes, edges)).toEqual([]);
  });

  it('reports a removed jev option as missing', () => {
    const { nodes, edges } = fixture();
    const jev = nodes.find((n) => n.id === 'jev1') as AppNode;
    const questions = jev.data.config!.questions as { criteria: { options: { id: string }[] } }[];
    questions[0]!.criteria.options = questions[0]!.criteria.options.filter((o) => o.id !== 'high');
    expect(findDanglingEdges(nodes, edges)).toEqual([
      { edgeId: 'e2', nodeId: 'jev1', handle: 'urgency.high', side: 'source', reason: 'missing' },
    ]);
  });

  it('reports a target handle that is an out port as direction', () => {
    const { nodes, edges } = fixture();
    edges[0]!.targetHandle = 'urgency.high';
    const result = findDanglingEdges(nodes, edges);
    expect(result).toEqual([
      { edgeId: 'e1', nodeId: 'jev1', handle: 'urgency.high', side: 'target', reason: 'direction' },
    ]);
  });

  it('skips unknown types, invalid configs and missing nodes', () => {
    const { nodes, edges } = fixture();
    nodes[1]!.type = 'mystery';
    nodes[2]!.data.config = { bogus: true };
    edges[3]!.target = 'ghost';
    expect(findDanglingEdges(nodes, edges)).toEqual([]);
  });

  it('uses default ports for null handles', () => {
    const { nodes } = fixture();
    const edges: Edge[] = [
      { id: 'x', source: 'input1', target: 'llm1', sourceHandle: null, targetHandle: null },
    ];
    expect(findDanglingEdges(nodes, edges)).toEqual([]);
    // jev1 has no plain 'out' -> it does (JEV has OUT_PORT); condition-less check via output source:
    const bad: Edge[] = [
      { id: 'y', source: 'out_low', target: 'llm1', sourceHandle: null, targetHandle: null },
    ];
    expect(findDanglingEdges(nodes, bad)).toEqual([
      { edgeId: 'y', nodeId: 'out_low', handle: 'out', side: 'source', reason: 'missing' },
    ]);
  });
});

describe('isValidConnection', () => {
  const { nodes, edges } = fixture();
  const c = (
    source: string | null,
    target: string | null,
    sourceHandle?: string | null,
    targetHandle?: string | null,
  ) => ({
    source: source as string,
    target: target as string,
    sourceHandle: sourceHandle ?? null,
    targetHandle: targetHandle ?? null,
  });

  it.each([
    ['accepts a new edge', c('input1', 'llm1'), true],
    ['accepts a cycle back-edge', c('llm1', 'jev1', 'out', 'in'), true],
    ['rejects missing source', c(null, 'llm1'), false],
    ['rejects missing target', c('input1', null), false],
    ['rejects unknown source node', c('ghost', 'llm1'), false],
    ['rejects unknown target node', c('input1', 'ghost'), false],
    ['rejects self connection', c('llm1', 'llm1'), false],
    ['rejects source handle that is not an out port', c('llm1', 'out_low', 'in'), false],
    ['rejects target handle that is not an in port', c('input1', 'llm1', 'out', 'out'), false],
    ['rejects unknown source port', c('jev1', 'llm1', 'urgency.nope'), false],
    ['accepts a branch port', c('jev1', 'out_high', 'urgency.high'), true],
    ['rejects a duplicate spelling default ports', c('input1', 'jev1', 'out', 'in'), false],
    ['rejects a duplicate with null handles', c('input1', 'jev1'), false],
    ['accepts a different port to the same target', c('jev1', 'llm1', 'out'), true],
  ])('%s', (_name, connection, expected) => {
    expect(isValidConnection(connection, nodes, edges)).toBe(expected);
  });

  it('allows unknown node types', () => {
    const ns = structuredClone(nodes);
    ns[0]!.type = 'mystery';
    expect(isValidConnection(c('input1', 'llm1', 'custom'), ns, [])).toBe(true);
  });
});

describe('explainConnection', () => {
  const { nodes, edges } = fixture();
  const c = (
    source: string,
    target: string,
    sourceHandle: string | null = null,
    targetHandle: string | null = null,
  ) => ({
    source,
    target,
    sourceHandle,
    targetHandle,
  });

  it.each([
    ['self', c('llm1', 'llm1'), "A node can't connect to itself."],
    ['missing-node', c('ghost', 'llm1'), 'The node no longer exists.'],
    ['duplicate', c('input1', 'jev1'), 'These two ports are already connected.'],
    [
      'no-source-port',
      c('jev1', 'llm1', 'urgency.nope'),
      '"Classify" has no output port "urgency.nope".',
    ],
    [
      'no-target-port',
      c('input1', 'llm1', 'out', 'out'),
      '"Draft escalation" has no input port "out".',
    ],
  ])('refuses with %s', (reason, connection, message) => {
    expect(explainConnection(connection, nodes, edges)).toMatchObject({
      ok: false,
      reason,
      message,
    });
  });

  it('accepts a new edge', () => {
    expect(explainConnection(c('input1', 'llm1'), nodes, edges)).toEqual({ ok: true });
  });

  it('names nodes by label when they have one', () => {
    const ns = structuredClone(nodes);
    ns.find((n) => n.id === 'jev1')!.data.label = 'Triage';
    expect(explainConnection(c('jev1', 'llm1', 'urgency.nope'), ns, edges)).toMatchObject({
      message: '"Triage" has no output port "urgency.nope".',
    });
    delete ns.find((n) => n.id === 'jev1')!.data.label;
    expect(explainConnection(c('jev1', 'llm1', 'urgency.nope'), ns, edges)).toMatchObject({
      message: '"jev1" has no output port "urgency.nope".',
    });
  });
});

describe('type-mismatch', () => {
  // No built-in node type declares a typed `in` port yet (see the typed-named-ports spec), so this is
  // exercised with a synthetic type registered just for this block, following the pattern used for
  // registry entries in createRegistry.test.ts.
  const DUMMY_TYPE = 'dummy-typed';

  beforeAll(() => {
    builtInNodeTypes[DUMMY_TYPE] = defineNodeType({
      type: DUMMY_TYPE,
      label: 'Dummy',
      configSchema: z.object({}),
      defaultConfig: {},
      ports: () => [{ id: 'in', direction: 'in', dataType: 'number' }],
      templatedFields: () => [],
      outputPaths: () => [],
    });
  });

  afterAll(() => {
    delete builtInNodeTypes[DUMMY_TYPE];
  });

  const nodes = [
    {
      id: 'llm1',
      type: 'llm',
      position: { x: 0, y: 0 },
      data: { config: { provider: 'p', model: 'm', prompt: '' } },
    },
    { id: 'dummy1', type: DUMMY_TYPE, position: { x: 0, y: 0 }, data: { config: {} } },
  ] as never as Parameters<typeof explainConnection>[1];
  const c = { source: 'llm1', target: 'dummy1', sourceHandle: 'out', targetHandle: 'in' };

  it('refuses a connection when both ports declare a type and they differ', () => {
    expect(explainConnection(c, nodes, [])).toMatchObject({
      ok: false,
      reason: 'type-mismatch',
      message: '"llm1" outputs string, but "dummy1" expects number.',
    });
  });

  it('is unaffected when the source omits a type (llm with a structured outputSchema)', () => {
    const untyped = nodes.map((n) =>
      n.id === 'llm1'
        ? { ...n, data: { config: { ...n.data.config, outputSchema: { type: 'object' } } } }
        : n,
    ) as never as Parameters<typeof explainConnection>[1];
    expect(explainConnection(c, untyped, []).ok).toBe(true);
  });

  it('is unaffected when the target omits a type (an untyped in port, same as every built-in target today)', () => {
    const untypedTarget = [
      nodes[0],
      { id: 'output1', type: 'output', position: { x: 0, y: 0 }, data: { config: { value: 'x' } } },
    ] as never as Parameters<typeof explainConnection>[1];
    expect(
      explainConnection(
        { source: 'llm1', target: 'output1', sourceHandle: 'out', targetHandle: 'in' },
        untypedTarget,
        [],
      ).ok,
    ).toBe(true);
  });
});

describe('connectionCandidates', () => {
  it('lists every other node with a compatible in port, disabling only the exact pairing already connected', () => {
    const { nodes, edges } = fixture();
    const result = connectionCandidates('jev1', 'urgency.high', 'out', nodes, edges);
    const byId = new Map(result.map((r) => [r.nodeId, r]));
    expect(byId.has('jev1')).toBe(false); // never itself
    expect(byId.has('input1')).toBe(false); // input has no in port to receive it
    expect(byId.get('llm1')?.ports).toEqual([
      {
        id: 'in',
        label: 'in',
        ok: false,
        message: 'These two ports are already connected.',
        reason: 'duplicate',
      },
    ]);
    expect(byId.get('out_high')?.ports).toEqual([{ id: 'in', label: 'in', ok: true }]);
    expect(byId.get('out_low')?.ports).toEqual([{ id: 'in', label: 'in', ok: true }]);
  });

  it('omits a node with no port in the opposite direction', () => {
    const { nodes, edges } = fixture();
    // Output nodes have no out port, so they can never be a source.
    expect(
      connectionCandidates('out_low', 'in', 'in', nodes, edges).some(
        (c) => c.nodeId === 'out_high',
      ),
    ).toBe(false);
  });

  it('mirrors for "Connect to…" (starting from an in port)', () => {
    const { nodes, edges } = fixture();
    const result = connectionCandidates('llm1', 'in', 'in', nodes, edges);
    const jev = result.find((r) => r.nodeId === 'jev1');
    expect(jev?.ports).toEqual(
      expect.arrayContaining([
        { id: 'out', label: 'out', ok: true },
        {
          id: 'urgency.high',
          label: 'urgency: High',
          ok: false,
          message: 'These two ports are already connected.',
          reason: 'duplicate',
        },
        { id: 'urgency.low', label: 'urgency: Low', ok: true },
      ]),
    );
  });
});

describe('annotations', () => {
  it('refuses connections to a note or group', () => {
    const nodes = [
      {
        id: 'a',
        type: 'input',
        position: { x: 0, y: 0 },
        data: { config: { fields: [] }, join: 'any' },
      },
      {
        id: 'note1',
        type: 'note',
        position: { x: 0, y: 0 },
        data: { annotation: { id: 'note1', kind: 'note', text: '', color: 'yellow' } },
      },
    ] as never as Parameters<typeof explainConnection>[1];
    const verdict = explainConnection(
      { source: 'a', target: 'note1', sourceHandle: null, targetHandle: null },
      nodes,
      [],
    );
    expect(verdict).toMatchObject({ ok: false, reason: 'missing-node' });
    expect(
      explainConnection(
        { source: 'note1', target: 'a', sourceHandle: null, targetHandle: null },
        nodes,
        [],
      ).ok,
    ).toBe(false);
  });
});

describe('edge cases', () => {
  const llmConfig = { provider: 'p', model: 'm', prompt: '' };
  const llm = (id: string, type?: string) =>
    ({
      id,
      ...(type === undefined ? {} : { type }),
      position: { x: 0, y: 0 },
      data: { config: llmConfig, join: 'any' },
    }) as never as AppNode;

  it('portsOf is undefined for annotations and for nodes without a type', () => {
    const note = {
      id: 'n',
      type: 'note',
      position: { x: 0, y: 0 },
      data: { annotation: { id: 'n', kind: 'note', text: '', color: 'yellow' } },
    } as never as AppNode;
    expect(portsOf(note)).toBeUndefined();
    expect(portsOf(llm('x'))).toBeUndefined();
    expect(portsOf(llm('x', 'llm'))?.map((p) => p.id)).toEqual(['in', 'out']);
  });

  it('treats an existing edge with null handles as the default-port pairing (duplicate)', () => {
    const nodes = [llm('a', 'llm'), llm('b', 'llm')];
    const edges: Edge[] = [
      { id: 'e', source: 'a', target: 'b', sourceHandle: null, targetHandle: null },
    ];
    expect(
      explainConnection(
        { source: 'a', target: 'b', sourceHandle: null, targetHandle: null },
        nodes,
        edges,
      ),
    ).toMatchObject({ ok: false, reason: 'duplicate' });
  });

  describe('candidates with typed ports', () => {
    beforeAll(() => {
      builtInNodeTypes['dummy-src'] = defineNodeType({
        type: 'dummy-src',
        label: 'Src',
        configSchema: z.object({}),
        defaultConfig: {},
        ports: () => [{ id: 'out', direction: 'out', dataType: 'string' }],
        templatedFields: () => [],
        outputPaths: () => [],
      });
      builtInNodeTypes['dummy-dst'] = defineNodeType({
        type: 'dummy-dst',
        label: 'Dst',
        configSchema: z.object({}),
        defaultConfig: {},
        ports: () => [{ id: 'in', direction: 'in', dataType: 'number' }],
        templatedFields: () => [],
        outputPaths: () => [],
      });
    });
    afterAll(() => {
      delete builtInNodeTypes['dummy-src'];
      delete builtInNodeTypes['dummy-dst'];
    });

    it('leaves out nodes whose only ports are refused for a structural reason, and unknown types', () => {
      const typed = (id: string, type: string) =>
        ({
          id,
          type,
          position: { x: 0, y: 0 },
          data: { config: {}, join: 'any' },
        }) as never as AppNode;
      const nodes = [typed('s', 'dummy-src'), typed('d', 'dummy-dst'), llm('mystery', 'mystery')];
      expect(connectionCandidates('s', 'out', 'out', nodes, [])).toEqual([]);
    });
  });
});
