// @vitest-environment node
import fixture from './fixtures/triage.workflow.json';
import { formatPath, parseWorkflow } from './migrate';

describe('parseWorkflow', () => {
  it('accepts the latest version', () => {
    const result = parseWorkflow(structuredClone(fixture));
    expect(result.ok).toBe(true);
  });

  it('loads a v1 file as v2 with no annotations', () => {
    const v1 = { ...structuredClone(fixture), schemaVersion: 1 } as Record<string, unknown>;
    delete v1.annotations;
    const result = parseWorkflow(v1);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.workflow.schemaVersion).toBe(2);
      expect(result.workflow.annotations).toEqual([]);
      expect(result.workflow.nodes).toHaveLength(fixture.nodes.length);
    }
  });

  it('reports an unknown annotation kind with its path', () => {
    const result = parseWorkflow({
      ...structuredClone(fixture),
      annotations: [{ id: 'x1', kind: 'sticker' }],
    });
    expect(result.ok).toBe(false);
    if (!result.ok && result.error.kind === 'invalid') {
      expect(result.error.issues[0]!.path).toBe('annotations[0].kind');
      expect(result.error.issues[0]!.message).toContain('Unknown annotation kind');
    }
  });

  it('refuses a newer version with a distinct error', () => {
    const result = parseWorkflow({ ...fixture, schemaVersion: 99 });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('newer-version');
  });

  it.each([[null], ['text'], [42], [[]]])('rejects non-object %j', (input) => {
    const result = parseWorkflow(input);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('not-object');
  });

  it('reports structural problems with paths', () => {
    const result = parseWorkflow({ ...fixture, name: '' });
    expect(result.ok).toBe(false);
    if (!result.ok && result.error.kind === 'invalid') {
      expect(result.error.issues.map((i) => i.path)).toContain('name');
    }
  });

  it('rejects an older version that has no migration', () => {
    const result = parseWorkflow({ ...fixture, schemaVersion: 0 });
    expect(result.ok).toBe(false);
  });
});

describe('parseWorkflow with an unusable schemaVersion', () => {
  it.each([['1'], [1.5], [undefined]])(
    'skips migration and reports the schema error for %s',
    (schemaVersion) => {
      expect(parseWorkflow({ ...fixture, schemaVersion }).ok).toBe(false);
    },
  );
});

describe('formatPath', () => {
  it('joins keys and indexes', () => {
    expect(formatPath(['questions', 0, 'criteria', 'options'])).toBe(
      'questions[0].criteria.options',
    );
    expect(formatPath([])).toBe('');
  });
});
