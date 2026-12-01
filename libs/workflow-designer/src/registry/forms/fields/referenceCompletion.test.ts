// @vitest-environment node
import { fromDefinition, WorkflowSchema } from '@openjcockpit/workflow-designer-core';
import { fixtureDefinition } from '@openjcockpit/workflow-designer-core/testing';
const triage = fixtureDefinition();
import {
  applyCompletion,
  buildCompletionContext,
  complete,
  MAX_COMPLETIONS,
  referenceQueryAt,
  type Completion,
  type CompletionContext,
} from './referenceCompletion';

describe('referenceQueryAt', () => {
  const at = (text: string) => referenceQueryAt(text.replace('|', ''), text.indexOf('|'));

  it.each([
    ['{{|', { start: 2, query: '' }],
    ['a {{jev|', { start: 4, query: 'jev' }],
    ['{{ jev1.urg|', { start: 3, query: 'jev1.urg' }],
    ['{{jev|1.x}}', { start: 2, query: 'jev' }],
    ['{{a.b}} and {{c|', { start: 14, query: 'c' }],
    ['{{a.b}} {{c.d}} x|', undefined],
    ['{{a.b}}|', undefined],
    ['{{a.b}|}', undefined],
    ['\\{{a|', undefined],
    ['no braces|', undefined],
    ['{|', undefined],
    ['|{{a', undefined],
  ])('%s', (text, expected) => {
    expect(at(text)).toEqual(expected);
  });
});

/** input1 → a → b → out, with b → a as a back edge. */
function ctx(overrides: Partial<CompletionContext> = {}): CompletionContext {
  const adjacency = new Map([
    ['input1', ['a']],
    ['a', ['b']],
    ['b', ['out', 'a']],
  ]);
  return {
    nodeId: 'out',
    nodes: [
      {
        id: 'input1',
        type: 'input',
        outputPaths: [
          { path: 'topic', type: 'string' },
          { path: 'meta.author' },
          { path: 'meta.tags' },
        ],
      },
      { id: 'a', type: 'llm', label: 'Draft', outputPaths: [{ path: 'text', type: 'string' }] },
      {
        id: 'b',
        type: 'jev',
        outputPaths: [
          { path: 'urgency.choice', type: 'string' },
          { path: 'urgency.confidence', type: 'number' },
          { path: 'urgency' },
          { path: 'flag' },
        ],
      },
      { id: 'out', type: 'output', outputPaths: [] },
      { id: 'free', type: 'agent', outputPaths: 'any' },
      { id: 'island', type: 'llm', outputPaths: [{ path: 'text', type: 'string' }] },
    ],
    adjacency,
    forward: new Map([
      ['input1', ['a']],
      ['a', ['b']],
      ['b', ['out']],
    ]),
    variables: [
      { name: 'tone', type: 'string' },
      { name: 'limit', type: 'number' },
    ],
    ...overrides,
  };
}

const inserts = (query: string, c = ctx()) => complete(query, c).map((x) => x.insert);

describe('complete', () => {
  it('offers upstream roots then $vars for an empty query, never the node itself or unreachable nodes', () => {
    expect(inserts('')).toEqual(['input1.', 'a.', 'b.', '$vars.']);
  });

  it('filters roots by prefix first, then substring', () => {
    expect(inserts('a')).toEqual(['a.', '$vars.']); // 'vars' contains an a
    const c = ctx({
      nodeId: 'out',
      nodes: [...ctx().nodes, { id: 'data', type: 'tool', outputPaths: [{ path: 'x' }] }],
    });
    c.adjacency.set('data', ['out']);
    expect(inserts('a', c)).toEqual(['a.', 'data.', '$vars.']);
    expect(inserts('INPUT')).toEqual(['input1.']);
  });

  it('describes roots with type and label', () => {
    expect(complete('a', ctx())[0]).toMatchObject({
      kind: 'node',
      complete: false,
      detail: 'llm · Draft',
    });
  });

  it('offers the first path segment after a root, marking leaves complete', () => {
    const items = complete('b.', ctx());
    expect(items.map((c) => [c.insert, c.complete])).toEqual([
      ['b.urgency', true], // both a leaf and a prefix: inserted as a leaf
      ['b.flag', true],
    ]);
    const meta = complete('input1.', ctx());
    expect(meta.map((c) => [c.insert, c.complete])).toEqual([
      ['input1.topic', true],
      ['input1.meta.', false],
    ]);
  });

  it('offers deeper segments', () => {
    expect(inserts('b.urgency.')).toEqual(['b.urgency.choice', 'b.urgency.confidence']);
    expect(inserts('b.urgency.con')).toEqual(['b.urgency.confidence']);
    expect(inserts('input1.meta.t')).toEqual(['input1.meta.tags', 'input1.meta.author']); // prefix, then substring
    expect(inserts('b.nope.')).toEqual([]);
  });

  it('shows a leaf’s declared type as detail, and "more…" for a namespace', () => {
    expect(complete('input1.', ctx()).map((c) => [c.insert, c.detail])).toEqual([
      ['input1.topic', 'string'],
      ['input1.meta.', 'more…'],
    ]);
    expect(complete('b.urgency.', ctx()).map((c) => [c.insert, c.detail])).toEqual([
      ['b.urgency.choice', 'string'],
      ['b.urgency.confidence', 'number'],
    ]);
    // a leaf whose type isn't declared shows no detail, not 'more…'
    expect(complete('b.', ctx()).find((c) => c.insert === 'b.flag')?.detail).toBeUndefined();
  });

  it('offers nothing after a node whose outputs are unknown', () => {
    const c = ctx();
    c.adjacency.set('free', ['out']);
    expect(inserts('free.', c)).toEqual([]);
    expect(inserts('', c)).toContain('free.');
  });

  it('offers declared variables after $vars.', () => {
    expect(complete('$vars.', ctx()).map((c) => [c.insert, c.detail, c.complete])).toEqual([
      ['$vars.tone', 'string', true],
      ['$vars.limit', 'number', true],
    ]);
    expect(inserts('$vars.li')).toEqual(['$vars.limit']);
    expect(inserts('$vars.tone.')).toEqual([]);
    expect(inserts('$vars.', ctx({ variables: [] }))).toEqual([]);
  });

  it('marks nodes that only run before this one by going round a loop', () => {
    // b is upstream of a only via the back edge b -> a.
    const items = complete('b', ctx({ nodeId: 'a' }));
    expect(items[0]).toMatchObject({ insert: 'b.', backward: true });
    expect(items[0]!.detail).toContain('previous iteration');
    expect(complete('b.', ctx({ nodeId: 'a' }))[0]!.backward).toBe(true);
    expect(complete('input1', ctx({ nodeId: 'a' }))[0]!.backward).toBeUndefined();
  });

  it('ignores queries that cannot be references', () => {
    expect(inserts('a b')).toEqual([]);
    expect(inserts('a..b')).toEqual([]);
    expect(inserts('a-')).toEqual([]);
  });

  it('caps the list', () => {
    const paths = Array.from({ length: 80 }, (_, i) => ({ path: `f${i}` }));
    const c = ctx();
    c.nodes[0] = { ...c.nodes[0]!, outputPaths: paths };
    expect(complete('input1.', c)).toHaveLength(MAX_COMPLETIONS);
  });
});

describe('applyCompletion', () => {
  const leaf: Completion = { insert: 'b.flag', label: 'flag', kind: 'path', complete: true };
  const root: Completion = { insert: 'b.', label: 'b', kind: 'node', complete: false };

  it('closes a complete reference and puts the caret after it', () => {
    expect(applyCompletion('x {{b.fl', 8, 4, leaf)).toEqual({ text: 'x {{b.flag}}', caret: 12 });
  });

  it('keeps an existing }} instead of adding a second', () => {
    expect(applyCompletion('{{b.fl}} tail', 6, 2, leaf)).toEqual({
      text: '{{b.flag}} tail',
      caret: 10,
    });
    expect(applyCompletion('{{b.fl }}', 6, 2, leaf)).toEqual({ text: '{{b.flag }}', caret: 11 });
  });

  it('leaves a root open for the next segment', () => {
    expect(applyCompletion('{{b', 3, 2, root)).toEqual({ text: '{{b.', caret: 4 });
  });

  it('replaces identifier characters after the caret', () => {
    expect(applyCompletion('{{b|junk}}'.replace('|', ''), 3, 2, root)).toEqual({
      text: '{{b.}}',
      caret: 4,
    });
  });

  it('keeps text after the caret', () => {
    expect(applyCompletion('{{a x', 3, 2, root).text).toBe('{{b. x');
  });
});

describe('buildCompletionContext', () => {
  const state = fromDefinition(WorkflowSchema.parse(structuredClone(triage)));

  it('lists upstream nodes with their real output paths', () => {
    const c = buildCompletionContext(state, 'llm1');
    expect(complete('', c).map((x) => x.insert)).toEqual(['input1.', 'jev1.', '$vars.']);
    expect(complete('jev1.urgency.', c).map((x) => x.insert)).toEqual([
      'jev1.urgency.choice',
      'jev1.urgency.confidence',
      'jev1.urgency.probabilities',
    ]);
  });

  it('treats unknown types as accepting any path, and drops dangling edges', () => {
    const nodes = state.nodes.map((n) => (n.id === 'jev1' ? { ...n, type: 'mystery' } : n));
    const edges = [...state.edges, { id: 'ghost', source: 'ghost', target: 'llm1' }];
    const c = buildCompletionContext({ ...state, nodes, edges }, 'llm1');
    expect(c.nodes.find((n) => n.id === 'jev1')?.outputPaths).toBe('any');
    expect(c.adjacency.has('ghost')).toBe(false);
  });

  it('treats a node without a type as accepting any path', () => {
    const nodes = state.nodes.map((n) => (n.id === 'jev1' ? { ...n, type: undefined } : n));
    const c = buildCompletionContext({ ...state, nodes }, 'llm1');
    expect(c.nodes.find((n) => n.id === 'jev1')).toMatchObject({ type: '', outputPaths: 'any' });
  });

  it('carries the variables', () => {
    const c = buildCompletionContext(
      { ...state, variables: [{ name: 'tone', type: 'string', default: 'dry' }] },
      'llm1',
    );
    expect(c.variables).toEqual([{ name: 'tone', type: 'string' }]);
  });
});
