import type { AppNode, ValidationIssue } from '@openjcockpit/workflow-designer-core';
import { MAX_RESULTS, buildSearchDocs, searchNodes, type SearchDoc } from './nodeSearch';

const doc = (id: string, over: Partial<SearchDoc> = {}): SearchDoc => ({
  id,
  type: 'llm',
  typeLabel: 'LLM',
  summary: '',
  text: '',
  ...over,
});

const ids = (query: string, docs: SearchDoc[]) => searchNodes(query, docs).map((h) => h.id);

describe('searchNodes', () => {
  it('ranks exact over prefix over word start over substring over subsequence', () => {
    const docs = [
      doc('a', { label: 'xtriagex' }), // substring
      doc('b', { label: 'trxixaxgxe' }), // subsequence
      doc('c', { label: 'my triage' }), // word start
      doc('d', { label: 'triage bot' }), // prefix
      doc('e', { label: 'triage' }), // exact
    ];
    expect(ids('triage', docs)).toEqual(['e', 'd', 'c', 'a', 'b']);
  });

  it('is case-insensitive and matches camel-case word starts', () => {
    expect(ids('TRIAGE', [doc('x', { label: 'Triage' })])).toEqual(['x']);
    const hits = searchNodes('bot', [
      doc('a', { label: 'xtriagebot' }),
      doc('b', { label: 'triageBot' }),
    ]);
    expect(hits.map((h) => h.id)).toEqual(['b', 'a']);
  });

  it('weights id and label above type above text', () => {
    const docs = [
      doc('t', { text: 'escalate' }),
      doc('y', { typeLabel: 'Escalate', type: 'escalate' }),
      doc('l', { label: 'Escalate' }),
    ];
    expect(ids('escalate', docs)).toEqual(['l', 'y', 't']);
  });

  it('searches the summary and templated text at the lowest weight', () => {
    const hits = searchNodes('refund', [
      doc('a', { summary: 'refund policy' }),
      doc('b', { text: 'Hello\nrefund me' }),
    ]);
    expect(hits.map((h) => [h.id, h.field])).toEqual([
      ['a', 'text'],
      ['b', 'text'],
    ]);
  });

  it('requires every free-text term to match', () => {
    const docs = [doc('one', { label: 'draft reply' }), doc('two', { label: 'draft' })];
    expect(ids('draft reply', docs)).toEqual(['one']);
  });

  it('reports the matched character ranges and field', () => {
    const [hit] = searchNodes('ag', [doc('x', { label: 'Triage' })]);
    expect(hit).toMatchObject({ id: 'x', field: 'label', ranges: [[3, 5]] });
    const [sub] = searchNodes('tge', [doc('x', { label: 'Triage' })]);
    expect(sub!.ranges).toEqual([
      [0, 1],
      [4, 6],
    ]);
  });

  it('filters with is:error, is:warning and type:', () => {
    const docs = [
      doc('a', { level: 'error' }),
      doc('b', { level: 'warning' }),
      doc('c', { type: 'jev', typeLabel: 'Judge', level: 'error' }),
      doc('d'),
    ];
    expect(ids('is:error', docs)).toEqual(['a', 'c']);
    expect(ids('is:warning', docs)).toEqual(['b']);
    expect(ids('type:jev', docs)).toEqual(['c']);
    expect(ids('type:judge is:error', docs)).toEqual(['c']);
    expect(ids('is:error a', docs)).toEqual(['a']);
  });

  it('treats unknown tokens as text', () => {
    expect(ids('foo:bar', [doc('a', { label: 'foo:bar' }), doc('b')])).toEqual(['a']);
  });

  it('lists errors first, then document order, for an empty query', () => {
    const docs = [
      doc('a'),
      doc('b', { level: 'error' }),
      doc('c', { level: 'warning' }),
      doc('d', { level: 'error' }),
    ];
    expect(ids('', docs)).toEqual(['b', 'd', 'a', 'c']);
  });

  it('keeps document order for equal scores', () => {
    expect(
      ids(
        'n',
        [doc('n2'), doc('n1'), doc('n3')].map((d) => ({ ...d, label: 'node' })),
      ),
    ).toEqual(['n2', 'n1', 'n3']);
  });

  it('caps the result list', () => {
    const docs = Array.from({ length: MAX_RESULTS + 20 }, (_, i) => doc(`n${i}`));
    expect(searchNodes('', docs)).toHaveLength(MAX_RESULTS);
    expect(searchNodes('n', docs)).toHaveLength(MAX_RESULTS);
  });

  it('returns nothing when nothing matches', () => {
    expect(ids('zzz', [doc('a')])).toEqual([]);
  });
});

describe('buildSearchDocs', () => {
  const workflowNode = (id: string, type: string | undefined, config = {}): AppNode => ({
    id,
    type,
    position: { x: 0, y: 0 },
    data: { config, join: 'any' },
  });
  const issue = (over: Partial<ValidationIssue>): ValidationIssue => ({
    level: 'error',
    code: 'x',
    message: 'm',
    ...over,
  });

  it('finds a note by its text and a group by its title', () => {
    const note = {
      id: 'n1',
      type: 'note',
      position: { x: 0, y: 0 },
      data: {
        annotation: { id: 'n1', kind: 'note', text: 'Remember the retries', color: 'yellow' },
      },
    } as AppNode;
    const group = {
      id: 'g1',
      type: 'group',
      position: { x: 0, y: 0 },
      data: { annotation: { id: 'g1', kind: 'group', title: 'Triage', color: 'blue' } },
    } as AppNode;
    const [n, g] = buildSearchDocs([note, group], []);
    expect(n).toMatchObject({
      id: 'n1',
      type: 'note',
      typeLabel: 'Note',
      text: 'Remember the retries',
    });
    expect(n).not.toHaveProperty('label');
    expect(g).toMatchObject({
      id: 'g1',
      type: 'group',
      typeLabel: 'Group',
      label: 'Triage',
      text: '',
    });
  });

  it('describes unknown types, unparseable configs and untyped nodes without failing', () => {
    const [unknown, broken, untyped] = buildSearchDocs(
      [
        workflowNode('a', 'mystery'),
        workflowNode('b', 'llm', { nonsense: 1 }),
        workflowNode('c', undefined),
      ],
      [],
    );
    expect(unknown).toMatchObject({ type: 'mystery', typeLabel: 'mystery', summary: '', text: '' });
    expect(broken).toMatchObject({ type: 'llm', typeLabel: 'LLM', text: '' });
    expect(untyped).toMatchObject({ type: '', typeLabel: '' });
  });

  it('flags a node by its worst issue, and skips issues that belong to no node', () => {
    const docs = buildSearchDocs(
      [workflowNode('a', 'llm'), workflowNode('b', 'llm'), workflowNode('c', 'llm')],
      [
        issue({ level: 'warning', nodeId: 'a' }),
        issue({ level: 'error', nodeId: 'a' }),
        issue({ level: 'warning', nodeId: 'b' }),
        issue({ level: 'warning', nodeId: 'b' }),
        issue({ level: 'error' }),
      ],
    );
    expect(docs.map((d) => d.level)).toEqual(['error', 'warning', undefined]);
  });
});
