// @vitest-environment node
import type { Workflow } from '../schema';
import { fixtureDefinition } from '../testing';
import { toMermaid } from './mermaid';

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

describe('toMermaid', () => {
  it('header line and direction', () => {
    expect(toMermaid(doc({}))).toBe('flowchart LR\n');
  });

  it('start/end nodes render as stadium shapes', () => {
    const text = toMermaid(
      doc({ nodes: [{ id: 'in1', type: 'input', join: 'any', config: { fields: [] } }] }),
    );
    expect(text).toContain('in1(["in1"])');
  });

  it('a decision node renders as a hexagon', () => {
    const text = toMermaid(
      doc({
        nodes: [
          {
            id: 'c1',
            type: 'condition',
            label: 'Check urgency',
            join: 'any',
            config: {
              branches: [
                { id: 'yes', when: 'x==1' },
                { id: 'else', else: true },
              ],
            },
          },
        ],
      }),
    );
    expect(text).toContain('c1{{"Check urgency (condition)"}}');
  });

  it('a default node renders as a rectangle', () => {
    const text = toMermaid(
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
    expect(text).toContain('t1["Reshape (transform)"]');
  });

  it('a node with no label renders its bare id, without the type suffix', () => {
    const text = toMermaid(
      doc({
        nodes: [
          { id: 't1', type: 'transform', join: 'any', config: { mode: 'fields', fields: [] } },
        ],
      }),
    );
    expect(text).toContain('t1["t1"]');
  });

  it('an edge from a condition branch port shows the branch as a label with no edge.label set', () => {
    const text = toMermaid(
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
    expect(text).toContain('c1 -- "yes" --> o1');
  });

  it('an ordinary out-port edge shows no label', () => {
    const text = toMermaid(
      doc({
        nodes: [
          { id: 'in1', type: 'input', join: 'any', config: { fields: [] } },
          { id: 'o1', type: 'output', join: 'any', config: { value: '' } },
        ],
        edges: [{ id: 'e1', source: { node: 'in1' }, target: { node: 'o1' } }],
      }),
    );
    expect(text).toContain('in1 --> o1');
    expect(text).not.toContain('--> o1 --');
  });

  it("join: 'all' adds a second text line; join: 'any' adds nothing", () => {
    const all = toMermaid(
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
    expect(all).toContain('t1["Reshape (transform)\n(join: all)"]');
    const any = toMermaid(
      doc({
        nodes: [
          { id: 't1', type: 'transform', join: 'any', config: { mode: 'fields', fields: [] } },
        ],
      }),
    );
    expect(any).not.toContain('join:');
  });

  it('a note renders as a stadium node with the note prefix and no edges', () => {
    const text = toMermaid(
      doc({
        annotations: [
          { id: 'note1', kind: 'note', text: 'Retries live in the caller.', color: 'yellow' },
        ],
      }),
    );
    expect(text).toContain('note1(["📝 Retries live in the caller."])');
    expect(text).not.toContain('note1 -->');
    expect(text).not.toContain('--> note1');
  });

  it('a group renders as a subgraph containing exactly its members', () => {
    const text = toMermaid(
      doc({
        nodes: [
          { id: 'a', type: 'input', join: 'any', config: { fields: [] } },
          { id: 'b', type: 'output', join: 'any', config: { value: '' } },
        ],
        annotations: [{ id: 'g1', kind: 'group', title: 'Triage', color: 'blue', members: ['a'] }],
      }),
    );
    const inside = text.slice(text.indexOf('subgraph g1'), text.indexOf('  end') + 6);
    expect(inside).toContain('a(["a"])');
    expect(inside).not.toContain('b(["b"])');
    expect(text).toContain('subgraph g1["Triage"]');
  });

  it('escapes a double quote in a label with #quot;', () => {
    const text = toMermaid(
      doc({
        nodes: [
          { id: 'o1', type: 'output', label: 'Say "hi"', join: 'any', config: { value: '' } },
        ],
      }),
    );
    expect(text).toContain('#quot;hi#quot;');
    expect(text).not.toContain('"hi"');
  });

  it('truncates a long note to 80 chars with an ellipsis', () => {
    const long = 'x'.repeat(120);
    const text = toMermaid(
      doc({ annotations: [{ id: 'note1', kind: 'note', text: long, color: 'yellow' }] }),
    );
    expect(text).toContain(`📝 ${'x'.repeat(80)}…`);
  });

  it('the empty workflow returns just the header plus a trailing newline', () => {
    expect(toMermaid(doc({}))).toBe('flowchart LR\n');
  });

  it('round-trips the support-ticket-triage fixture to a fixed golden string', () => {
    const text = toMermaid(fixtureDefinition());
    expect(text).toBe(
      [
        'flowchart LR',
        '  input1(["input1"])',
        '  jev1{{"Classify (jev)"}}',
        '  llm1["Draft escalation (llm)"]',
        '  out_high(["out_high"])',
        '  out_low(["out_low"])',
        '',
        '  input1 --> jev1',
        '  jev1 -- "high" --> llm1',
        '  llm1 --> out_high',
        '  jev1 -- "low" --> out_low',
        '',
      ].join('\n'),
    );
  });

  it('defines each note color class once', () => {
    const text = toMermaid(
      doc({
        annotations: [
          { id: 'n1', kind: 'note', text: 'a', color: 'yellow' },
          { id: 'n2', kind: 'note', text: 'b', color: 'yellow' },
        ],
      }),
    );
    expect(text.match(/classDef /g)).toHaveLength(1);
    expect(text).toContain('class n1 ');
    expect(text).toContain('class n2 ');
  });
});
