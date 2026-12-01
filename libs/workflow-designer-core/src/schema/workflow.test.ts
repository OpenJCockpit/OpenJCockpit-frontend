// @vitest-environment node
import fixture from './fixtures/triage.workflow.json';
import { resolvePort, slug } from './ids';
import { WorkflowSchema } from './workflow';

const clone = () => structuredClone(fixture) as Record<string, unknown>;

describe('WorkflowSchema', () => {
  it('parses the fixture and applies defaults', () => {
    const wf = WorkflowSchema.parse(fixture);
    expect(wf.nodes.every((n) => n.join === 'any')).toBe(true);
    expect(wf.settings.maxIterations).toBe(50);
    const minimal = WorkflowSchema.parse({
      schemaVersion: 2,
      id: 'x',
      name: 'x',
      nodes: [],
      edges: [],
    });
    expect(minimal.settings).toEqual({});
    expect(minimal.variables).toEqual([]);
  });

  it('strips unknown top-level keys', () => {
    const wf = WorkflowSchema.parse({ ...clone(), extra: 1 });
    expect('extra' in wf).toBe(false);
  });

  it.each([
    ['bad slug', (d: Record<string, unknown>) => ((d.nodes as { id: string }[])[0]!.id = 'Bad-Id')],
    ['empty name', (d: Record<string, unknown>) => (d.name = '')],
    ['wrong schemaVersion', (d: Record<string, unknown>) => (d.schemaVersion = 1)],
    ['missing nodes', (d: Record<string, unknown>) => delete d.nodes],
  ])('rejects %s', (_name, mutate) => {
    const doc = clone();
    mutate(doc);
    expect(WorkflowSchema.safeParse(doc).success).toBe(false);
  });
});

describe('ids', () => {
  it('slug accepts `vars` and `input`, rejects `$` and leading digits', () => {
    expect(slug.safeParse('vars').success).toBe(true);
    expect(slug.safeParse('input').success).toBe(true);
    expect(slug.safeParse('$vars').success).toBe(false);
    expect(slug.safeParse('1a').success).toBe(false);
  });

  it('resolvePort defaults by direction', () => {
    expect(resolvePort({}, 'out')).toBe('out');
    expect(resolvePort({}, 'in')).toBe('in');
    expect(resolvePort({ port: 'x.y' }, 'out')).toBe('x.y');
  });
});

describe('annotation schema', () => {
  const parse = (annotations: unknown[]) => WorkflowSchema.safeParse({ ...clone(), annotations });

  it('accepts notes and groups and fills defaults', () => {
    const r = parse([
      { id: 'note1', kind: 'note' },
      { id: 'group1', kind: 'group' },
    ]);
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.annotations).toEqual([
        { id: 'note1', kind: 'note', text: '', color: 'yellow' },
        { id: 'group1', kind: 'group', title: 'Group', color: 'blue', members: [] },
      ]);
    }
  });

  it('defaults a missing annotations array to empty', () => {
    const doc = clone();
    delete doc.annotations;
    const r = WorkflowSchema.safeParse(doc);
    expect(r.success && r.data.annotations).toEqual([]);
  });

  it('rejects an unknown kind with a readable message', () => {
    const r = parse([{ id: 'x1', kind: 'sticker' }]);
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0]!.message).toContain('Unknown annotation kind');
  });

  it.each([
    ['a bad colour', { id: 'n1', kind: 'note', color: 'purple' }],
    ['a bad id', { id: 'Bad Id', kind: 'note' }],
    ['a bad member id', { id: 'n1', kind: 'group', members: ['Bad Id'] }],
  ])('rejects %s', (_name, annotation) => {
    expect(parse([annotation]).success).toBe(false);
  });

  it('rejects a non-positive size', () => {
    const doc = { ...clone(), ui: { sizes: { note1: { w: 0, h: 10 } } } };
    expect(WorkflowSchema.safeParse(doc).success).toBe(false);
  });
});
