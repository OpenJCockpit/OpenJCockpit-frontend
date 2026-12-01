// @vitest-environment node
import type { Workflow } from '../schema';
import { fixtureDefinition } from '../testing';
import { toDot } from './dot';

function doc(patch: Partial<Workflow>): Workflow {
  return {
    schemaVersion: 2,
    id: 'wf1',
    name: 'test',
    settings: {},
    variables: [],
    nodes: [],
    edges: [],
    annotations: [],
    ...patch,
  };
}

describe('toDot', () => {
  it('the empty workflow', () => {
    expect(toDot(doc({}))).toBe('digraph workflow {\n  rankdir=LR;\n}\n');
  });

  it('start/end nodes use shape=oval', () => {
    const text = toDot(
      doc({ nodes: [{ id: 'in1', type: 'input', join: 'any', config: { fields: [] } }] }),
    );
    expect(text).toContain('in1 [shape=oval, label="in1"];');
  });

  it('a decision node uses shape=diamond', () => {
    const text = toDot(
      doc({
        nodes: [
          {
            id: 'c1',
            type: 'condition',
            label: 'Check',
            join: 'any',
            config: { branches: [{ id: 'yes', when: 'x==1' }] },
          },
        ],
      }),
    );
    expect(text).toContain('c1 [shape=diamond, label="Check (condition)"];');
  });

  it('a default node uses shape=box', () => {
    const text = toDot(
      doc({
        nodes: [
          {
            id: 't1',
            type: 'transform',
            label: 'Reshape',
            join: 'any',
            config: { mode: 'fields', fields: [] },
          },
        ],
      }),
    );
    expect(text).toContain('t1 [shape=box, label="Reshape (transform)"];');
  });

  it('a node with no label renders its bare id', () => {
    const text = toDot(
      doc({
        nodes: [
          { id: 't1', type: 'transform', join: 'any', config: { mode: 'fields', fields: [] } },
        ],
      }),
    );
    expect(text).toContain('t1 [shape=box, label="t1"];');
  });

  it("join: 'all' appends a second label line", () => {
    const text = toDot(
      doc({
        nodes: [
          {
            id: 't1',
            type: 'transform',
            label: 'Reshape',
            join: 'all',
            config: { mode: 'fields', fields: [] },
          },
        ],
      }),
    );
    expect(text).toContain('label="Reshape (transform)\n(join: all)"');
  });

  it('places each node only in its own group cluster', () => {
    const text = toDot(
      doc({
        nodes: [
          { id: 'a', type: 'input', join: 'any', config: { fields: [] } },
          { id: 'b', type: 'input', join: 'any', config: { fields: [] } },
        ],
        annotations: [
          { id: 'g1', kind: 'group', title: 'One', color: 'blue', members: ['a'] },
          { id: 'g2', kind: 'group', title: 'Two', color: 'blue', members: ['b'] },
        ],
      }),
    );
    const [, afterG1] = text.split('subgraph cluster_g1 {');
    const [g1, rest] = afterG1!.split('subgraph cluster_g2 {');
    expect(g1).toContain('a [');
    expect(g1).not.toContain('b [');
    expect(rest).toContain('b [');
  });

  it('groups get the cluster_ prefix', () => {
    const text = toDot(
      doc({
        nodes: [{ id: 'a', type: 'input', join: 'any', config: { fields: [] } }],
        annotations: [{ id: 'g1', kind: 'group', title: 'Triage', color: 'blue', members: ['a'] }],
      }),
    );
    expect(text).toContain('subgraph cluster_g1 {');
    expect(text).toContain('label="Triage";');
  });

  it('notes use shape=note with a fillcolor', () => {
    const text = toDot(
      doc({ annotations: [{ id: 'note1', kind: 'note', text: 'hi', color: 'yellow' }] }),
    );
    expect(text).toContain(
      'note1 [shape=note, style=filled, fillcolor="#f3d76b", fontcolor="#1c1a10", label="📝 hi"];',
    );
  });

  it('escapes a double quote and a backslash in a label', () => {
    const text = toDot(
      doc({
        nodes: [
          {
            id: 'o1',
            type: 'output',
            label: 'Say "hi" \\ bye',
            join: 'any',
            config: { value: '' },
          },
        ],
      }),
    );
    expect(text).toContain('label="Say \\"hi\\" \\\\ bye (output)"');
  });

  it('an edge from a branch port shows the branch as a label', () => {
    const text = toDot(
      doc({
        nodes: [
          {
            id: 'c1',
            type: 'condition',
            join: 'any',
            config: { branches: [{ id: 'yes', when: 'x==1' }] },
          },
          { id: 'o1', type: 'output', join: 'any', config: { value: '' } },
        ],
        edges: [{ id: 'e1', source: { node: 'c1', port: 'yes' }, target: { node: 'o1' } }],
      }),
    );
    expect(text).toContain('c1 -> o1 [label="yes"];');
  });

  it('round-trips the support-ticket-triage fixture to a fixed golden string', () => {
    const text = toDot(fixtureDefinition());
    expect(text).toBe(
      [
        'digraph workflow {',
        '  rankdir=LR;',
        '  node [fontname="Helvetica"];',
        '',
        '  input1 [shape=oval, label="input1"];',
        '  jev1 [shape=diamond, label="Classify (jev)"];',
        '  llm1 [shape=box, label="Draft escalation (llm)"];',
        '  out_high [shape=oval, label="out_high"];',
        '  out_low [shape=oval, label="out_low"];',
        '',
        '  input1 -> jev1;',
        '  jev1 -> llm1 [label="high"];',
        '  llm1 -> out_high;',
        '  jev1 -> out_low [label="low"];',
        '}',
        '',
      ].join('\n'),
    );
  });
});
